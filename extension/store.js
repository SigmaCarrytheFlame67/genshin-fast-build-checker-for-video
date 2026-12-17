'use strict';
class Library {
  static opened;
  static open() {
    if(!this.opened)this.opened=new Promise((resolve,reject)=>{
      const req=indexedDB.open('prism-local',1);
      req.onupgradeneeded=()=>{
        const db=req.result;
        db.createObjectStore('sessions',{keyPath:'id'});
        db.createObjectStore('frames',{keyPath:'id'}).createIndex('session','session');
      };
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(req.error);
    });
    return this.opened;
  }
  static async query(table,action,mode='readonly') {
    const db=await this.open();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(table,mode);
      const req=action(tx.objectStore(table));
      tx.oncomplete=()=>resolve(req?.result);
      tx.onabort=()=>reject(tx.error||Error('Database unavailable'));
    });
  }
  static async create(title,url=''){
    const session={title,url,id:crypto.randomUUID(),created:Date.now()};
    await this.query('sessions',s=>s.put(session),'readwrite');
    return session;
  }
  static list(){return this.query('sessions',s=>s.getAll()).then(a=>a.sort((x,y)=>y.created-x.created))}
  static async frames(id){return (await this.query('frames',s=>s.index('session').getAll(id))).sort((a,b)=>a.stamp-b.stamp)}
  static put(frame){return this.query('frames',s=>s.put(frame),'readwrite')}
  static drop(id){return this.query('frames',s=>s.delete(id),'readwrite')}
  static async remove(id){
    const db=await this.open();
    await new Promise((resolve,reject)=>{
      const tx=db.transaction(['frames','sessions'],'readwrite');
      tx.objectStore('sessions').delete(id);
      const table=tx.objectStore('frames');
      const req=table.index('session').openKeyCursor(id);
      req.onsuccess=()=>{
        const cur=req.result;
        if(cur){table.delete(cur.primaryKey);cur.continue()}
      };
      tx.oncomplete=resolve;
      tx.onabort=()=>reject(tx.error);
    });
  }
}

class FrameCollector {
  constructor(session,mode,onChange=()=>{}){
    this.session=session;
    this.selector=new Prism.Selector(mode);
    this.sample=document.createElement('canvas');
    this.sample.width=320;
    this.sample.height=180;
    this.ctx=this.sample.getContext('2d',{willReadFrequently:true});
    this.best=document.createElement('canvas');
    this.frame=this.best.getContext('2d',{alpha:false});
    this.count=0;
    this.onChange=onChange;
    this.pending=new Set();
  }
  draw(video,stamp,rect=null,force=false){
    if(!video.videoWidth||video.readyState<2||this.count>=120)return;
    const crop=rect||[0,0,video.videoWidth,video.videoHeight];
    this.ctx.drawImage(video,...crop,0,0,320,180);
    const desc=Prism.describe(this.ctx.getImageData(0,0,320,180).data);
    const {keep,replace}=this.selector.step(desc,stamp);
    if(keep)this.write(keep);
    if(replace||force){
      const scale=Math.min(1,1920/crop[2],1440/crop[3]);
      const w=Math.round(crop[2]*scale),h=Math.round(crop[3]*scale);
      if(w!==this.best.width||h!==this.best.height){this.best.width=w;this.best.height=h}
      this.frame.drawImage(video,...crop,0,0,w,h);
    }
    if(force){
      this.selector.flush(true);
      this.write({stamp},true);
    }
  }
  write(candidate,manual=false){
    if(!candidate||this.count>=120)return;
    this.count++;
    // toBlob snapshots the current canvas before the next scene can replace it.
    const p=new Promise((resolve,reject)=>this.best.toBlob(b=>b?resolve(b):reject(Error('Could not encode frame')),'image/jpeg',.96))
      .then(blob=>Library.put({blob,id:crypto.randomUUID(),session:this.session.id,stamp:candidate.stamp,
        kind:'Other', character:'',weapon:'',artifact:'',stats:{},text:'',manual,star:false}))
      .then(()=>this.onChange(this.count))
      .catch(e=>{this.error=e;this.count--})
      .finally(()=>this.pending.delete(p));
    this.pending.add(p);
  }
  async finish(){
    this.write(this.selector.flush());
    await Promise.all(this.pending);
    if(this.error)throw this.error;
    return this.count;
  }
}
