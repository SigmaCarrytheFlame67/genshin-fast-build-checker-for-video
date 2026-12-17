'use strict';
class Reader {
  constructor(){this.worker=null}
  async prepare(lang) {
    if(this.lang===lang && this.worker)return;
    this.close();
    const local=name=>new URL('vendor/'+name,location.href).href;
    this.worker=await Tesseract.createWorker(lang==='both'?['chi_sim','eng']:['eng'],1,{
      workerPath:local('worker.min.js'),workerBlobURL:false,
      corePath:local('core.js'),langPath:local('').replace(/\/$/,''),
      cacheMethod:'none',gzip:true
    });
    this.lang=lang;
    await this.worker.setParameters({tessedit_pageseg_mode:'11',preserve_interword_spaces:'1',user_defined_dpi:'200'});
  }
  close(){this.worker?.terminate();this.worker=null}
  static mask(img,region) {
    // Upscale white and gold lettering, then invert for dark-on-white OCR.
    const [x,y,w,h]=region;
    const width=img.width*w,height=img.height*h;
    const scale=Math.min(3.2, Math.max(1.25,1950/img.width));
    const canvas=document.createElement('canvas');
    canvas.width=Math.round(width*scale);canvas.height=Math.round(height*scale);
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(img,x*img.width,y*img.height,width,height,0,0,canvas.width,canvas.height);
    const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
    const d=pixels.data;
    for(let i=0;i<d.length;i+=4){
      const l=.32*d[i]+.52*d[i+1]+.16*d[i+2];
      d[i]=d[i+1]=d[i+2]=(212-l)*4;
    }
    ctx.putImageData(pixels,0,0);
    return canvas;
  }
  static lines(data){
    const lines=(data.blocks||[]).flatMap(b=>b.paragraphs.flatMap(p=>p.lines));
    if(!lines.length)return data.text.trim();
    const rows=[];
    // The game lays out labels and values in separate columns.
    for(const line of lines.sort((a,b)=>a.bbox.y0-b.bbox.y0)){
      const {y0,y1}=line.bbox,mid=(y0+y1)/2;
      let group=rows.find(row=>Math.abs(row.mid-mid)<.52*Math.min(y1-y0,row.h));
      if(!group){group={mid,h:y1-y0,items:[]};rows.push(group)}
      group.items.push(line);
    }
    return rows.map(r=>r.items.sort((a,b)=>a.bbox.x0-b.bbox.x0).map(t=>t.text.trim()).join(' ')).join('\n');
  }
  async read(blob,lang){
    await this.prepare(lang);
    const img=await createImageBitmap(blob);
    try{
      const info=await this.worker.recognize(Reader.mask(img,[.02,.02,.96,.96]),{}, {text:true,blocks:true});
      let text=Reader.lines(info.data);
      let details=Prism.parse(text);
      if(Object.keys(details.stats).length<2 && !details.weapon){
        const right=await this.worker.recognize(Reader.mask(img,[.665,.055,.335,.865]),{}, {text:true,blocks:true});
        const extra=Reader.lines(right.data);
        if(extra){text=extra+'\n'+text;details=Prism.parse(text)}
      }
      return {...details,text};
    }finally{img.close()}
  }
}
