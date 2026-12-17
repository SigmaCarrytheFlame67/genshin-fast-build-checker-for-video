const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
require('../extension/vendor/names.js');
const {Selector,describe,similarity,parse,time,source,at}=require('../extension/core.js');

test('source links keep Bilibili parts but strip tracking data',()=>{
  const link='https://www.bilibili.com/video/BV1xx/?p=3&foo=unwanted';
  assert.equal(at(link,166.75),'https://www.bilibili.com/video/BV1xx/?p=3&t=166');
  assert.equal(source('https://www.youtube.com/watch?v=abc_123&list=abc'),'https://www.youtube.com/watch?v=abc_123');
  assert.equal(source('https://www.youtube.com.evil.test/watch?v=xyz'),'');
  assert.equal(source('javascript:alert(1)'),'');
  assert.equal(at('',11),'');
});
test('timestamps roll over correctly',()=>{
  assert.equal(time(166.25),'02:46.3');
  assert.equal(time(59.98),'01:00.0');
  assert.equal(time(3600),'1:00:00.0');
});
test('Chinese OCR labels, weapon, and character dictionary',()=>{
  const r=parse('枫 原 万 叶\n苍古自由之誓\n精炼1阶\n元素精通 1,018\n暴击率 22.9%\n暴击伤害 123.1%\n元素充能效率 111.7%');
  assert.equal(r.character,'Kaedehara Kazuha');
  assert.equal(r.weapon,'Freedom-Sworn');
  assert.equal(r.stats['CRIT Rate'],'22.9%');
  assert.equal(r.stats['CRIT DMG'],'123.1%');
  assert.equal(r.stats['Energy Recharge'],'111.7%');
  assert.equal(r.stats.Refinement,'1');
});
test('English stat parsing flags suspect and unreadable fields',()=>{
  const r=parse('Max HP 11.561\nATK 612 +577\nCRIT Rate 7.2%\nEnergy Recharge 104.7X\nElemental Mastery');
  assert.equal(r.kind,'Attributes');
  assert.equal(r.stats.ATK,'612+577');
  assert.deepEqual(r.review,['Max HP','Energy Recharge','Elemental Mastery']);
});
test('Bilingual dictionary recognizes common equipment',()=>{
  const r=parse("Electro / Keqing\nLion’s Roar\nBase ATK 327\nRefinement Rank 2");
  assert.equal(r.character,'Keqing');
  assert.equal(r.weapon,"Lion's Roar");
  assert.equal(r.kind,'Weapon');
  assert.equal(r.stats.Refinement,'2');
  assert.equal(parse('Thundering Fury\nSet Bonus').kind,'Artifacts');
});
function screen(offset){
  const pixels=new Uint8Array(320*180*4);
  for(let x=220+offset;x<255+offset;x+=3)for(let y=20;y<150;y+=3){
    const i=4*(y*320+x);
    pixels.fill(255,i,i+3);
  }
  return describe(pixels);
}
test('sharpest stable frame kept once, even if page recurs',()=>{
  const a=screen(0), b=screen(50);
  assert(similarity(a,b)<.1);
  assert(similarity(a,a)>.99);
  const s=new Selector();
  s.step(a,1);s.step({...a,sharp:a.sharp+1},2);
  assert.equal(s.step(b,3).keep.stamp,2);
  s.step(b,4);
  assert.equal(s.step(a,5).keep.stamp,3);
  s.step(a,6);
  assert.equal(s.flush(),null);
});
test('rapid mode allows single frames, balanced ignores transitions',()=>{
  const a=screen(0),s=new Selector(),q=new Selector('quick');
  s.step(a,1);q.step(a,1);
  assert.equal(s.flush(),null);
  assert.equal(q.flush().stamp,1);
});
test('blank frames ignored',()=>{
  const q=new Selector('quick');
  q.step(describe(new Uint8Array(320*180*4)),1);
  assert.equal(q.flush(),null);
});
test('manifest packages local assets and has no persistent host grants',()=>{
  const dir=path.join(__dirname,'../extension');
  const m=require('../extension/manifest.json');
  assert.equal(m.manifest_version,3);
  assert(!m.host_permissions);
  for(const file of [m.action.default_popup,m.background.service_worker,...Object.values(m.icons),
    'vendor/core.js','vendor/worker.min.js','vendor/chi_sim.traineddata.gz','vendor/eng.traineddata.gz']){
    assert(fs.statSync(path.join(dir,file)).size>0);
  }
});
