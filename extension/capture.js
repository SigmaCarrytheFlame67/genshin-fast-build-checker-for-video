'use strict';
const video=document.querySelector('video');
let active=null;
function snapshot(){
  return active?{live:true,id:active.session.id,count:active.grab.count,elapsed:Math.floor((Date.now()-active.start)/1000)}:{live:false};
}
async function begin(m){
  if(active)throw Error('Already scanning');
  const stream=await navigator.mediaDevices.getUserMedia({
    audio:false,video:{mandatory:{chromeMediaSource:'tab',chromeMediaSourceId:m.token,
    maxWidth:2560,maxHeight:1440,maxFrameRate:30}}
  });
  try {
    video.srcObject=stream;
    await Promise.race([video.play(),new Promise((_,reject)=>setTimeout(()=>reject(Error('Player stream timed out. Restart the scan.')),8000))]);
    const session=await Library.create(m.title,m.url);
    active={session,grab:new FrameCollector(session,m.mode),stream,tabId:m.tabId,start:Date.now(),info:null};
    stream.getVideoTracks()[0].onended=()=>finish('Tab capture ended.');
    active.timer=setInterval(()=>{try{sample()}catch(e){finish(e.message)}},60);
    return snapshot();
  } catch(e){ stream.getTracks().forEach(t=>t.stop()); video.srcObject=null; throw e; }
}
function sample(force=false){
  if(!active)return;
  const {info,grab,start}=active;
  if(!info && Date.now()-start<2200)return;
  if(!info || Date.now()-info.at>2200)return finish('Scan stopped because the player was no longer visible.');
  if(Date.now()-info.at>475)return;
  if(Date.now()-start>=120000 || grab.count>=120 || info.ended)return finish();
  if(grab.error)return finish(grab.error.message);
  if(!info.rate&&!force)return;
  const rect=info.rect.map((v,i)=>Math.max(0,Math.round(v*(i%2?video.videoHeight:video.videoWidth))));
  grab.draw(video,info.time+info.rate*(Date.now()-info.at)/1000,rect,force);
}
async function finish(notice=''){
  if(!active)return snapshot();
  const {timer,stream,session,grab}=active;
  active=null;
  clearInterval(timer);
  stream.getTracks().forEach(t=>t.stop());
  video.srcObject=null;
  try{await grab.finish()}catch(e){notice=e.message}
  await chrome.runtime.sendMessage({to:'background',cmd:'done',notice,id:session.id});
  return snapshot();
}
chrome.runtime.onMessage.addListener((m,sender,respond)=>{
  if(m.to==='clock'){
    if(active && sender.tab?.id===active.tabId){
      active.info=m.info;
      if(m.info?.blocked)finish('A dialog covered the player. Earlier captures were kept.');
      else if(!m.info)finish('Scan stopped because the player changed or moved out of view.');
      respond({live:!!active});
    }
    else respond({live:false});
    return;
  }
  if(m.to!=='capture')return;
  (async()=>{
    if(m.cmd==='start')return begin(m);
    if(m.cmd==='navigation' && m.tabId===active?.tabId)return finish('Scan stopped on navigation.');
    if(m.cmd==='stop')return finish();
    if(m.cmd==='keep')await sample(true);
    return snapshot();
  })().then(respond,e=>respond({error:e.message}));
  return true;
});
