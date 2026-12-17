const test=require('node:test');
const assert=require('node:assert/strict');
const {breakdown}=require('../extension/rolls.js');
test('printed counts override estimates including zero',()=>{
 const result=breakdown({rollInputs:{'CR%':{total:'54.8',other:'5',shown:'14'},EM:{shown:'0'}}});
 assert.equal(result.stats['CR%'],'Shown · 14 rolls');
 assert.equal(result.stats.EM,'Shown · 0 rolls');
});
test('OCR totals require explicit other sources',()=>{
 const f={stats:{'Energy Recharge':'105.8%'}};
 assert.match(breakdown(f).stats['ER%'],/Unknown/);
 f.rollInputs={'ER%':{other:'100'}};
 assert.match(breakdown(f).stats['ER%'],/Estimated.*lines: 1 ·/);
});
test('fallback spells out equipment assumptions',()=>{
 assert.match(breakdown({}).budget,/Estimated 40–45/);
 assert.match(breakdown({artifact:'Instructor'}).budget,/32–37/);
});
test('ambiguous totals retain multiple possibilities',()=>{
 assert.match(breakdown({rollInputs:{'CR%':{total:'54.8',other:'5'}}}).stats['CR%'],/13, 14, 15/);
});
