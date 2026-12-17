'use strict';
const el=id=>document.getElementById(id);
const send=async(cmd,props={})=>{
  const r=await chrome.runtime.sendMessage({to:'background',cmd,...props});
  if(!r||r.error)throw Error(r?.error||'Capture unavailable. Reload the page.');
  return r;
};
let tab;
let busy=false;
function showError(e){el('err').textContent=e.message}
function render(status){
  el('recording').hidden=!status.live;
  el('setup').hidden=!!status.live;
  el('library').disabled=!!status.live;
  el('status').textContent=status.live?'● Scanning':'Local only';
  el('status').classList.toggle('live',!!status.live);
  if(status.live){
    el('elapsed').textContent=Prism.time(status.elapsed).split('.')[0]+' / 02:00';
    el('count').textContent=status.count+' frames kept';
  }else{
    el('start').disabled=!Prism.source(tab?.url);
    if(el('start').disabled)el('hint').textContent='Open a Bilibili or YouTube video to scan, or choose a local file below.';
  }
}
async function command(cmd){
  busy=true;
  el('err').textContent='';
  for(const id of ['start','save','finish'])el(id).disabled=true;
  try{
    render(await send(cmd,{tab:{id:tab.id,title:tab.title,url:tab.url},mode:el('mode').value}));
    if(cmd!=='keep')window.close();
  }catch(e){showError(e)}
  finally{busy=false;el('save').disabled=el('finish').disabled=false;el('start').disabled=!Prism.source(tab?.url)}
}
el('start').onclick=()=>command('start');
el('save').onclick=()=>command('keep');
el('finish').onclick=()=>command('stop');
el('library').onclick=()=>chrome.tabs.create({url:chrome.runtime.getURL('gallery.html')});
(async()=>{
  [tab]=await chrome.tabs.query({active:true,currentWindow:true});
  render(await send('status'));
  setInterval(async()=>{if(!busy)render(await send('status'))},950);
})().catch(showError);
