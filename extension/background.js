'use strict';
importScripts('core.js');
const forward=(cmd,extra={})=>chrome.runtime.sendMessage({to:'capture',cmd,...extra});
async function exists(){
  return (await chrome.runtime.getContexts({contextTypes:['OFFSCREEN_DOCUMENT']})).length>0;
}
async function status(){
  return await exists() ? await forward('status') : {live:false};
}
async function start(tab,mode){
  const url=Prism.source(tab.url);
  if(!url)throw Error('Open a YouTube or Bilibili video first.');
  if((await status()).live)throw Error('A capture is already active.');
  if(!await exists())await chrome.offscreen.createDocument({
    url:'capture.html',reasons:['USER_MEDIA'],justification:'Select clear screenshots from a user-started video tab capture.'
  });
  const [{result:info}]=await chrome.scripting.executeScript({
    target:{tabId:tab.id},func:probe,args:[false]
  });
  if(info?.blocked)throw Error('Sign-in form over player. Try local files or screenshots.');
  if(!info || info.source!==tab.url.split('#')[0])throw Error('Play the video and keep its player fully visible.');
  const token=await chrome.tabCapture.getMediaStreamId({targetTabId:tab.id});
  const response=await forward('start',{token,tabId:tab.id,title:tab.title,url,info,mode});
  if(response.error)throw Error(response.error);
  try{
    const [{result}]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:probe,args:[true,info.source]});
    if(!result)throw Error('The video changed. Start a new scan.');
  }catch(e){await forward('stop');throw e}
  await chrome.action.setBadgeBackgroundColor({color:'#bc285b'});
  await chrome.action.setBadgeText({text:'REC'});
  return response;
}

// Injected only on click. Send the visible video rectangle and player clock, no page content.
function probe(watch,expected){
  const inspect=()=>{
    const video=[...document.querySelectorAll('video')].filter(v=>v.videoWidth && v.readyState>=2)
      .sort((a,b)=>b.clientWidth*b.clientHeight-a.clientWidth*a.clientHeight)[0];
    if(!video)return null;
    const r=video.getBoundingClientRect();
    if(r.width<160||r.height<90||r.top< -2||r.left< -2||r.right>innerWidth+2||r.bottom>innerHeight+2)return null;
    for(const el of document.querySelectorAll('input[type=password],input[autocomplete=username],[role=dialog],[aria-modal=true],iframe[src*="passport"]')){
      const b=el.getBoundingClientRect();
      if(b.width && b.height && b.left<r.right && b.right>r.left && b.top<r.bottom && b.bottom>r.top && getComputedStyle(el).visibility==='visible')return {blocked:true};
    }
    const scale=Math.min(r.width/video.videoWidth,r.height/video.videoHeight);
    const w=video.videoWidth*scale,h=video.videoHeight*scale;
    return {rect:[(r.left+(r.width-w)/2)/innerWidth,(r.top+(r.height-h)/2)/innerHeight,w/innerWidth,h/innerHeight],
      source:location.href.split('#')[0],time:video.currentTime,rate:video.paused?0:video.playbackRate,ended:video.ended,at:Date.now()};
  };
  if(!watch)return inspect();
  clearInterval(globalThis.__prismClock);
  const page=location.href.split('#')[0];
  if(page!==expected)return false;
  const tick=async()=>{
    try{
      const response=await chrome.runtime.sendMessage({to:'clock',info:location.href.split('#')[0]===page?inspect():null});
      if(response?.live)return;
    }catch{}
    clearInterval(globalThis.__prismClock);
  };
  globalThis.__prismClock=setInterval(tick,180);
  tick();
  return true;
}

async function handle(m){
  if(m.cmd==='status')return status();
  if(m.cmd==='start')return start(m.tab,m.mode);
  if(m.cmd==='stop'||m.cmd==='keep')return forward(m.cmd);
  if(m.cmd==='done'){
    await chrome.action.setBadgeText({text:''});
    const params=new URLSearchParams({id:m.id,notice:m.notice||''});
    await chrome.tabs.create({url:chrome.runtime.getURL('gallery.html?'+params)});
    return {ok:true};
  }
}
chrome.runtime.onMessage.addListener((m,sender,respond)=>{
  if(m.to!=='background'||sender.tab)return;
  handle(m).then(respond,e=>respond({error:e.message}));
  return true;
});
chrome.commands.onCommand.addListener(async cmd=>{
  if(cmd==='keep'&&(await status()).live)await forward('keep');
});
// Discard the old crop immediately on a full navigation, even if the player
// script is gone before it can signal the URL change.
chrome.tabs.onUpdated.addListener((tabId,change)=>{
  if(change.status==='loading')exists().then(open=>open&&forward('navigation',{tabId})).catch(()=>{});
});
