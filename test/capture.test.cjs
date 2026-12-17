const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const Prism=require('../extension/core.js');

function fixture(){
  let receiver, timer;
  const messages=[],samples=[];
  const track={stop(){this.stopped=true}};
  const stream={getTracks:()=>[track],getVideoTracks:()=>[track]};
  const video={videoWidth:1600,videoHeight:900,play:async()=>{}};
  class Collector {
    count=0;
    draw(_,time,rect,force){samples.push({time,rect:[...rect],force});this.count++}
    async finish(){return this.count}
  }
  const context={
    navigator:{mediaDevices:{getUserMedia:async()=>stream}},
    chrome:{runtime:{onMessage:{addListener(fn){receiver=fn}},sendMessage:async m=>messages.push(m)}},
    document:{querySelector:()=>video},FrameCollector:Collector,
    Library:{create:async()=>({id:'demo'})},
    setInterval(fn){timer=fn;return 1},clearInterval(){timer=null},setTimeout(){},
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../extension/capture.js'),'utf8'),context);
  const send=(cmd,data={},tab=71)=>new Promise(resolve=>receiver({
    to:cmd==='tick'?'clock':'capture',cmd,...data
  },{tab:{id:tab}},resolve));
  const tick=(tab=71,rate=1)=>send('tick',{info:{rect:[.1,.2,.5,.5],time:11.5,rate,at:Date.now()}},tab);
  return {messages,samples,track,send,tick,sample:()=>timer?.()};
}
test('no frame until clock arrives, ignores other tabs, saves only the requested region',async()=>{
  const h=fixture();
  await h.send('start',{tabId:71});
  h.sample();
  await h.tick(82);h.sample();
  assert.equal(h.samples.length,0);
  await h.tick();h.sample();
  assert.deepEqual(h.samples[0].rect,[160,180,800,450]);
  assert(h.samples[0].time>=11.5&&h.samples[0].time<12);
  await h.tick(71,0);h.sample();
  assert.equal(h.samples.length,1);
  await h.send('keep');
  assert(h.samples[1].force);
  await h.send('stop');
  assert(h.track.stopped);
  assert.equal(h.messages[0].cmd,'done');
  assert.equal(h.messages[0].id,'demo');
});
test('only the captured tab can end the scan on a full navigation',async()=>{
  const h=fixture();
  await h.send('start',{tabId:71});
  await h.send('navigation',{tabId:55});
  assert.equal((await h.send('status')).live,true);
  await h.send('navigation',{tabId:71});
  assert(h.track.stopped);
  assert.equal((await h.send('status')).live,false);
});
test('player loss ends capture',async()=>{
  const h=fixture();
  await h.send('start',{tabId:71});
  await h.send('tick',{info:null});
  assert(h.track.stopped);
});
test('worker starts offscreen capture and filters nonvideo URLs',async()=>{
  let listener,created=false,role,stored;
  const page='https://www.youtube.com/watch?v=demo';
  const chrome={
    runtime:{onMessage:{addListener(fn){listener=fn}},getContexts:async()=>created?[{}]:[],
      sendMessage:async m=>{stored=m;return {live:true}}},
    offscreen:{createDocument:async opts=>{role=opts.reasons[0];created=true}},
    scripting:{executeScript:async request=>[{result:request.args[0]?true:{source:page}}]},
    tabCapture:{getMediaStreamId:async()=> 'test-stream'},
    action:{setBadgeText:async()=>{},setBadgeBackgroundColor:async()=>{}},
    commands:{onCommand:{addListener(){}}},tabs:{onUpdated:{addListener(){}}}
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../extension/background.js'),'utf8'),{chrome,Prism,importScripts(){}});
  const send=url=>new Promise(resolve=>listener({to:'background',cmd:'start',tab:{id:3,url}},{},resolve));
  assert((await send('https://example.org/')).error);
  assert(!created);
  assert((await send(page)).live);
  assert.equal(role,'USER_MEDIA');
  assert.equal(stored.tabId,3);
  assert.equal(stored.token,'test-stream');
});
