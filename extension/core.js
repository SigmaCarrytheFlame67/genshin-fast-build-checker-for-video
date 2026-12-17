'use strict';
(() => {
const categories = ['Attributes','Weapon','Artifacts','Constellation','Talents','Other'];
const time = seconds => {
  const n = Math.max(0, Math.round(seconds * 10));
  const t = Math.floor(n/10);
  return (t >= 3600 ? Math.floor(t/3600) + ':' : '') +
    [Math.floor(t/60)%60,t%60].map(v=>String(v).padStart(2,'0')).join(':')+'.'+n%10;
};

function source(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:') return '';
    if (/^(www\.|m\.)?youtube\.com$/.test(u.hostname)) {
      const v = u.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]+$/.test(v)) return 'https://www.youtube.com/watch?v='+v;
    }
    if (/^(www\.|m\.)?bilibili\.com$/.test(u.hostname) && /^\/video\/(BV\w+|av\d+)\/?$/i.test(u.pathname)) {
      const p = u.searchParams.get('p');
      return u.origin+u.pathname+(p && /^\d+$/.test(p)?'?p='+p:'');
    }
  } catch {}
  return '';
}

function at(url,sec) {
  if (!source(url)) return '';
  const u=new URL(source(url));
  u.searchParams.set('t',Math.floor(sec));
  return u.href;
}

// A compact map of bright text edges. Weight the UI rails more than character animations.
function describe(rgba, width=320, height=180) {
  const lum=new Uint8Array(width*height);
  for (let i=0,j=0;i<lum.length;i++,j+=4) lum[i]=(rgba[j]+2*rgba[j+1]+rgba[j+2])>>2;
  const vector=new Float32Array(40*30);
  let left=0,right=0,middle=0,sharp=0;
  for(let y=2;y<height-2;y++){
    const row=Math.floor(y*30/height)*40;
    for(let x=2;x<width-2;x++){
      const i=y*width+x;
      const l=lum[i];
      if(l<115)continue;
      const lap=4*l-lum[i-1]-lum[i+1]-lum[i-width]-lum[i+width];
      if(lap<48)continue;
      const margin=x<width*.26||x>width*.68;
      const weight=margin?1:0.42;
      const bin=row+Math.floor(x*40/width);
      vector[bin]+=weight*Math.min(lap/128,2);
      sharp+=weight*lap*lap;
      if(y<height*.09||y>height*.92)continue;
      if(x<width*.26)left++;
      else if(x>width*.68)right++;
      else middle++;
    }
  }
  let norm=0;
  for(const x of vector)norm+=x*x;
  return {vector,norm:Math.sqrt(norm),sharp, left,right,middle};
}
function similarity(a,b){
  if(!a.norm||!b.norm)return 0;
  let sum=0;
  for(let i=0;i<a.vector.length;i++)sum+=a.vector[i]*b.vector[i];
  return sum/(a.norm*b.norm);
}

class Selector {
  constructor(mode='balanced') {
    this.mode=mode;
    this.recent=[];
    this.reset();
  }
  reset(){ this.key=null; this.best=null; this.count=0; }
  step(desc,stamp) {
    const change=!this.key || similarity(desc,this.key)<(this.mode==='quick'?.77:.67);
    const keep=change?this.flush():null;
    if(!this.key)this.key=desc;
    this.count++;
    const replace=!this.best || desc.sharp>this.best.desc.sharp;
    if(replace)this.best={desc,stamp};
    return {keep,replace};
  }
  flush(force=false) {
    const candidate=this.best;
    const seen=this.count;
    this.reset();
    if(!candidate)return null;
    const {desc}=candidate;
    const text=desc.left+desc.right+desc.middle;
    const panel=desc.right>46 || (desc.middle>100 && desc.left>15);
    if(!force && (text<55 || (this.mode!=='quick' && (!panel || seen<2))))return null;
    if(!force && this.recent.some(old=>similarity(old,desc)>.91))return null;
    this.recent.push(desc);
    if(this.recent.length>25)this.recent.shift();
    return candidate;
  }
}

const clean = str=>str.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]/g,'');
function identify(lines,kind) {
  const names=globalThis.PRISM_NAMES?.[kind]||[];
  const matches=[];
  for(const line of lines){
    const s=clean(line);
    for(const [en,cn] of names){
      for(const word of [en,cn]){
        const w=clean(word);
        if(!w || w.length<2 || (w.length<4 && /^[a-z]+$/.test(w) && s!==w))continue;
        if(s.includes(w))matches.push({name:en,n:w.length});
      }
    }
  }
  return matches.sort((a,b)=>b.n-a.n)[0]?.name||'';
}
function parse(text) {
  const lines=text.split(/\n/).map(s=>s.trim()).filter(Boolean);
  const flat=text.replace(/\s+/g,'');
  const stats={}, review=new Set();
  const fields=[
    ['CRIT DMG',/crit(?:ical)?(?:dmg|damage)|暴击伤害/i],
    ['CRIT Rate',/crit(?:ical)?rate|暴击率/i],
    ['Energy Recharge',/energyrecharge|元素充能效率/i],
    ['Elemental Mastery',/elementalmastery|元素精通/i],
    ['Max HP',/maxhp|生命值上限/i],
    ['Base ATK',/baseatk|基础攻击力/i],
    ['ATK',/atk|攻击力/i], ['DEF',/def|防御力/i],
    ['Refinement',/refinement(?:rank)?|精炼(?:等级|第)?/i],
    ['Level',/^(?:lv\.?|level|等级)/i],
    ['Incoming Healing',/incominghealingbonus|受治疗加成/i],
    ['Healing Bonus',/healingbonus|治疗加成/i],
    ['Damage Bonus',/(?:pyro|cryo|anemo|dendro|electro|geo|hydro|physical)dmgbonus|(?:火|冰|风|草|雷|岩|水)元素伤害加成|物理伤害加成/i]
  ];
  for(const line of lines){
    const s=line.replace(/\s+/g,'');
    for (const [key,rx] of fields) {
      const m=rx.exec(s);
      if(!m)continue;
      const tail=s.slice(m.index+m[0].length);
      const v=tail.match(/^[：:·•|]*([\d,]+(?:\.\d+)?%?(?:[+/][\d,]+(?:\.\d+)?%?)?)/);
      if(v && /\d/.test(v[1]) && (key!=='Refinement'||/^[1-5]$/.test(v[1]))){
        if(!stats[key])stats[key]=v[1];
        if(/CRIT|Energy|Bonus|Healing/.test(key)&&!v[1].endsWith('%'))review.add(key);
        if(/Max HP|ATK|DEF|Mastery/.test(key)&&/\./.test(v[1])&&!v[1].endsWith('%'))review.add(key);
        if(tail.length>v[0].length && key!=='Refinement')review.add(key);
      }else if(/CRIT|Energy|Mastery|Refinement/.test(key))review.add(key);
      break;
    }
  }
  const weapon=identify(lines,'weapons');
  const artifact=identify(lines,'artifacts');
  const character=identify(lines.slice(0,10),'characters');
  let kind='Other';
  if(weapon||/refinement|精炼|基础攻击力|baseatk/i.test(flat))kind='Weapon';
  else if(artifact||/setbonus|套装效果|件套/i.test(flat))kind='Artifacts';
  else if(/combat(?:talent|skills)|战斗天赋|被动天赋|normalattack|普通攻击/.test(flat.toLowerCase()))kind='Talents';
  else if(/activateconstellation|命之座激活|命星/.test(flat.toLowerCase()))kind='Constellation';
  else if(Object.keys(stats).length>0||/详细信息|好友度|好感|friendship/i.test(flat))kind='Attributes';
  return {character,weapon,artifact,kind,stats,review:[...review]};
}

const api={Selector,describe,similarity,parse,source,at,time,categories};
if(typeof module!=='undefined')module.exports=api;
else globalThis.Prism=api;
})();
