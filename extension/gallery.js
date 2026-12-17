'use strict';
const $=id=>document.getElementById(id);
const {time,categories}=Prism;
const video=$('video');
const reader=new Reader();
const urls=new Map();
let session,frames=[],visible=[],current=null,starred=false,job=null,localURL='',localId='';
function uri(f){
  if(!urls.has(f.id))urls.set(f.id,URL.createObjectURL(f.blob));
  return urls.get(f.id);
}
function release(){
  for(const url of urls.values())URL.revokeObjectURL(url);
  urls.clear();
}
function notice(text){
  $('toast').textContent=text;
  $('toast').hidden=!text;
}
function error(e){notice(e.message||String(e))}
window.addEventListener('unhandledrejection',e=>error(e.reason));
function elem(tag,label,cls){
  const el=document.createElement(tag);
  if(label)el.textContent=label;
  if(cls)el.className=cls;
  return el;
}
function option(name,id){
  const opt=elem('option',name);opt.value=id;return opt;
}
for(const name of categories){
  $('kind').append(option(name,name));
  $('filter').append(option(name,name));
}
$('help').onclick=()=>$('instructions').showModal();
$('got').onclick=()=>$('instructions').close();
$('import').onclick=$('drop').onclick=()=>$('file').click();
$('file').onchange=async()=>{
  const files=[...$('file').files];
  $('file').value='';
  await load(files);
};
window.ondragover=e=>e.preventDefault();
window.ondrop=e=>{e.preventDefault();load([...e.dataTransfer.files])};
function closeLocal(){
  video.pause();
  video.removeAttribute('src');
  video.load();
  if(localURL)URL.revokeObjectURL(localURL);
  localId=localURL='';
  $('local').hidden=true;
  $('home').hidden=!!session;
}
$('closeLocal').onclick=closeLocal;

async function openSession(id){
  if(id!==session?.id){starred=false;$('filter').value=''}
  const list=await Library.list();
  $('sessions').replaceChildren(...list.map(s=>option(new Date(s.created).toLocaleDateString()+' · '+s.title,s.id)));
  session=list.find(s=>s.id===id)||list[0];
  $('home').hidden=!!session||!!localURL;
  $('gallery').hidden=!session;
  release();
  if(!session){frames=[];return}
  $('sessions').value=session.id;
  $('heading').textContent=session.title;
  frames=await Library.frames(session.id);
  render();
}
$('sessions').onchange=()=>{closeLocal();openSession($('sessions').value)};
$('remove').onclick=async()=>{
  if(!confirm('Permanently delete this scan and all its frames?'))return;
  await Library.remove(session.id);
  if(localId===session.id)localId='';
  await openSession();
};
function filename(f){return 'genshin-'+time(f.stamp).replaceAll(':','-')+'-'+f.id.slice(0,5)+'.jpg'}
function render(){
  const filter=$('filter').value;
  visible=frames.filter(f=>(!starred||f.star)&&(!filter||f.kind===filter));
  $('all').classList.toggle('selected',!starred);
  $('stars').classList.toggle('selected',starred);
  $('all').textContent='All frames · '+frames.length;
  $('stars').textContent='★ Starred · '+frames.filter(f=>f.star).length;
  $('note').textContent=!frames.length?'No frames saved. Try Rapid detection, slower playback or Keep frame.':
    !visible.length?'No frames match these filters. Try All frames and All pages.':
    'Select a frame to review it. OCR may misread small digits. Export includes the '+visible.length+' visible frame'+(visible.length===1?'':'s')+'.';
  $('read').disabled=$('export').disabled=!visible.length||!!job;
  const cards=$('cards');
  cards.replaceChildren();
  for(const f of visible){
    const card=elem('article','','card');
    const btn=elem('button','','preview');
    const img=new Image();
    img.alt='View frame at '+time(f.stamp);
    img.loading='lazy';img.src=uri(f);
    const label=f.character||f.weapon||f.artifact||(f.kind==='Other'?(f.manual?'Saved frame':'Build frame'):f.kind);
    btn.append(img,elem('span',time(f.stamp),'stamp'),elem('strong',label));
    const desc=[f.kind==='Other'?'':f.kind,f.weapon!==label?f.weapon:'',f.artifact!==label?f.artifact:''].filter(v=>v&&v!==label).join(' · ');
    btn.append(elem('small',desc||(f.scanned?'Text scanned':'Open to inspect')));
    btn.onclick=()=>view(f);
    const star=elem('button',f.star?'★':'☆','star'+(f.star?' gold':''));
    star.title=f.star?'Remove star':'Star frame';
    star.onclick=async()=>{f.star=!f.star;await Library.put(f);render()};
    card.append(btn,star);cards.append(card);
  }
}
$('all').onclick=()=>{starred=false;render()};
$('stars').onclick=()=>{starred=true;render()};
$('filter').onchange=render;
async function task(label,run){
  if(job)return;
  notice('');
  job={stop:false};
  $('task').textContent=label;
  $('progress').hidden=false;
  $('meter').value=0;
  $('gallery').inert=$('local').inert=$('import').disabled=true;
  try{await run(job)}catch(e){error(e)}
  finally{
    job=null;
    $('gallery').inert=$('local').inert=$('import').disabled=false;
    $('progress').hidden=true;
    render();
  }
}
$('stop').onclick=()=>{if(job){job.stop=true;$('task').textContent='Finishing current frame…'}};
function update(label,ratio){$('task').textContent=label;$('meter').value=Math.min(1,Math.max(0,ratio))}
async function load(files){
  if(job||$('viewer').open||!files.length)return;
  notice('');
  closeLocal();
  const file=files[0];
  if(file.type.startsWith('image/')){
    await task('Importing screenshots',async ctrl=>{
      const set=await Library.create(files.length===1?file.name:'Screenshots');
      try{
        let i=0;
        for(const f of files.slice(0,120)){
          if(ctrl.stop)break;
          if(!['image/png','image/jpeg','image/webp'].includes(f.type))continue;
          const image=await createImageBitmap(f);
          const c=document.createElement('canvas');
          const ratio=Math.min(1,2560/image.width,1600/image.height);
          c.width=image.width*ratio;c.height=image.height*ratio;
          c.getContext('2d').drawImage(image,0,0,c.width,c.height);image.close();
          const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.97));
          if(blob)await Library.put({id:crypto.randomUUID(),session:set.id,stamp:i++,blob,kind:'Other',stats:{},manual:true});
          update('Importing screenshots',i/files.length);
        }
      }finally{await openSession(set.id)}
    });
    return;
  }
  $('fileTitle').textContent=file.name;
  video.onloadedmetadata=()=>{
    if(!Number.isFinite(video.duration)||!video.videoWidth){closeLocal();notice('Unsupported video. Try an MP4 or WebM file.');return}
    $('home').hidden=true;$('local').hidden=false;
    $('end').value=video.duration.toFixed(2);
    $('start').value=Math.max(0,video.duration-60).toFixed(2);
    video.currentTime=+$('start').value;
  };
  video.onerror=()=>{if(localURL){closeLocal();notice('This video cannot play in your browser. Try an H.264 MP4 or WebM.')}};
  video.src=localURL=URL.createObjectURL(file);
}
$('markStart').onclick=()=>$('start').value=video.currentTime.toFixed(2);
$('markEnd').onclick=()=>$('end').value=video.currentTime.toFixed(2);
async function localSession(){
  if(!localId)localId=(await Library.create($('fileTitle').textContent)).id;
  return {id:localId};
}
$('manual').onclick=async()=>{
  video.pause();
  if(video.readyState<2)return notice('Wait for the video frame to load.');
  const collector=new FrameCollector(await localSession(),'quick');
  collector.draw(video,video.currentTime,null,true);
  await collector.finish();
  await openSession(localId);
  notice('Kept the current frame.');
};
$('scan').onclick=()=>{
  const start=Number($('start').value),end=Math.min(video.duration,Number($('end').value));
  if(!Number.isFinite(start+end)||start<0||end<=start||end-start>120.01)return notice('Choose a range between 0 and 120 seconds within this file.');
  task('Scanning video',async ctrl=>{
    video.pause();
    const mode=$('mode').value;
    const collector=new FrameCollector(await localSession(),mode);
    let last=-1;
    try{
      await new Promise((resolve,reject)=>{
        const old=video.playbackRate;
        let cb,done=false;
        const finish=e=>{
          if(done)return;
          done=true;clearInterval(poll);
          if(cb)video.cancelVideoFrameCallback(cb);
          video.pause();video.playbackRate=old;
          if(e)reject(e);else resolve();
        };
        // Slideshow videos can display a single encoded frame for half a second.
        // In that case there is no second frame callback to establish stability.
        const poll=setInterval(()=>{
          if(ctrl.stop||video.ended||collector.count>=120||video.currentTime>=end)finish();
          else if(collector.error||video.error)finish(collector.error||Error('Video decoding failed.'));
          else if(!video.seeking && video.readyState>=2 && video.currentTime-last>.095)
            take(video.currentTime);
        },55);
        function take(stamp){
          try{
            collector.draw(video,stamp);
            last=stamp;
            update('Scanning '+time(stamp)+' · '+collector.count+' kept',(stamp-start)/(end-start));
          }catch(e){finish(e)}
        }
        function step(now,meta){
          if(done)return;
          const stamp=meta.mediaTime;
          try{
            if(stamp>=end||ctrl.stop)return finish();
            if(!video.seeking && stamp>=start-.04 && stamp-last>=(mode==='quick'?.028:.055))take(stamp);
            cb=video.requestVideoFrameCallback(step);
          }catch(e){finish(e)}
        }
        video.currentTime=start;
        video.playbackRate=Number($('tempo').value);
        cb=video.requestVideoFrameCallback(step);
        video.play().catch(finish);
      });
    }finally{
      const n=await collector.finish();
      await openSession(localId);
      notice(n===120?'120 frames kept. Scan a shorter range to cover the rest.':n+' new frames kept. Review them below.');
    }
  });
};
function apply(f,info){
  for(const key of ['character','weapon','artifact'])if(!f[key])f[key]=info[key];
  if(f.kind==='Other')f.kind=info.kind;
  f.text=info.text;f.stats=info.stats;f.review=info.review;f.scanned=true;
  if(!f.edited)f.notes=Object.entries(f.stats).map(([k,v])=>k+'  '+v).join('\n');
}
$('read').onclick=()=>task('Loading local OCR',async ctrl=>{
  const targets=visible.slice();
  try{
    for(const [i,f] of targets.entries()){
      if(ctrl.stop)break;
      update('Reading '+(i+1)+' of '+targets.length+' · '+time(f.stamp),i/targets.length);
      const info=await reader.read(f.blob,$('lang').value);
      apply(f,info);
      await Library.put(f);
    }
  }finally{reader.close()}
});
$('export').onclick=()=>task('Preparing ZIP',async ctrl=>{
  const zip={},records=[];
  for(const f of visible){
    if(ctrl.stop)return;
    const name=filename(f);
    zip[name]=new Uint8Array(await f.blob.arrayBuffer());
    records.push({image:name,seconds:f.stamp,source:Prism.at(session.url,f.stamp),page:f.kind,
      character:f.character||'',weapon:f.weapon||'',artifact:f.artifact||'',notes:f.notes||'',
      artifactBreakdown:breakdown(f),rollInputs:f.rollInputs||{},ocrStats:f.stats,ocrText:f.text||'',checkAgainstImage:f.review||[],starred:!!f.star});
    update('Packing '+name,records.length/visible.length);
  }
  zip['builds.json']=fflate.strToU8(JSON.stringify({title:session.title,frames:records},null,2));
  const a=elem('a');
  a.download='genshin-builds.zip';
  a.href=URL.createObjectURL(new Blob([fflate.zipSync(zip,{level:0})],{type:'application/zip'}));
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),15000);
});

function view(f){
  if(!f)return;
  current=f;
  const i=visible.indexOf(f);
  $('viewer').classList.remove('large');
  $('index').textContent=(i+1)+' / '+visible.length;
  $('prev').disabled=i<=0;$('next').disabled=i>=visible.length-1;
  $('timestamp').textContent=time(f.stamp);
  $('full').src=$('saveImg').href=uri(f);
  $('saveImg').download=filename(f);
  const link=Prism.at(session.url,f.stamp);
  $('seek').hidden=!link&&session.id!==localId;
  $('seek').href=link||'#';
  $('seek').onclick=link?null:e=>{e.preventDefault();$('viewer').close();video.currentTime=f.stamp;video.scrollIntoView()};
  $('favorite').textContent=f.star?'★ Starred':'☆ Star';
  for(const k of ['kind','weapon','character','artifact'])$(k).value=f[k]||'';
  $('stats').value=f.notes||''; renderRolls(f);
  $('caution').hidden=!f.review?.length;
  $('caution').textContent='Check against image · '+(f.review||[]).join(', ');
  $('raw').textContent=f.text||'No text captured yet.';
  $('one').textContent=f.scanned?'Read again':'Read this frame';
  if(!$('viewer').open)$('viewer').showModal();
}
$('viewer').onclose=()=>{current=null;render()};
$('closeView').onclick=()=>$('viewer').close();
$('zoom').onclick=()=>$('viewer').classList.toggle('large');
$('prev').onclick=()=>view(visible[visible.indexOf(current)-1]);
$('next').onclick=()=>view(visible[visible.indexOf(current)+1]);
$('favorite').onclick=()=>{current.star=!current.star;Library.put(current);view(current)};
$('trash').onclick=async()=>{
  const f=current;
  if(!confirm('Delete this frame?'))return;
  await Library.drop(f.id);
  frames=frames.filter(x=>x!==f);
  URL.revokeObjectURL(urls.get(f.id));urls.delete(f.id);
  $('viewer').close();
};
for(const k of ['kind','character','weapon','artifact','stats'])$(k).oninput=()=>{
  current[k==='stats'?'notes':k]=$(k).value;
  if(k==='stats')current.edited=true;
  Library.put(current);
};
$('one').onclick=async()=>{
  const f=current;
  $('one').disabled=true;$('one').textContent='Reading locally…';
  $('trash').disabled=true;
  try{
    apply(f,await reader.read(f.blob,$('lang').value));
    await Library.put(f);
    if(current===f)view(f);
  }catch(e){$('one').textContent='OCR failed · Retry';error(e)}
  finally{$('one').disabled=$('trash').disabled=false;reader.close()}
};
const params=new URLSearchParams(location.search);
if(params.get('notice'))notice(params.get('notice'));
openSession(params.get('id'));

function renderRolls(frame){
  const container=$('rollRows');
  container.replaceChildren();
  const refresh=()=>{
    const result=breakdown(frame);
    $('budget').textContent=result.budget;
    for(const out of container.querySelectorAll('output'))out.textContent=result.stats[out.dataset.stat];
  };
  for(const stat of Object.keys(tiers)){
    const row=document.createElement('fieldset');
    const legend=document.createElement('legend');
    legend.textContent=stat;
    row.append(legend);
    for(const key of ['total','other','shown']){
      const input=document.createElement('input');
      input.type='number';
      input.min='0';
      input.step=key==='shown'?'1':'any';
      input.placeholder=key;
      input.setAttribute('aria-label',stat+' '+key);
      input.value=rollValues(frame,stat)[key];
      input.oninput=()=>{
        frame.rollInputs??={};
        frame.rollInputs[stat]??={};
        frame.rollInputs[stat][key]=input.value;
        refresh();
        Library.put(frame);
      };
      row.append(input);
    }
    const output=document.createElement('output');
    output.dataset.stat=stat;
    row.append(output);
    container.append(row);
  }
  refresh();
}
