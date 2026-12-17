'use strict';
const tiers={'CR%':[272,311,350,389],'CD%':[544,622,699,777],'ER%':[453,518,583,648],'HP%':[408,466,525,583],'ATK%':[408,466,525,583],'DEF%':[510,583,656,729],EM:[1632,1865,2098,2331],ATK:[1362,1556,1751,1945],DEF:[1620,1852,2083,2315],HP:[20913,23900,26888,29875]};
function estimateRolls(stat,total,other,printed){
 if(printed!=='')return Number.isInteger(+printed)&&+printed>=0?'Shown · '+printed+' rolls':'Check printed count';
 if(total===''||other==='')return 'Enter both values or a printed count.';
 const target=Math.round((total-other)*100),tol=stat.endsWith('%')?10:100;
 let sums=new Set([0]),matches=[];
 for(let n=0;n<=30;n++){
  if([...sums].some(v=>Math.abs(v-target)<=tol+n*.5))matches.push(n);
  if(n*tiers[stat][0]>target+tol+20)break;
  const next=new Set();
  for(const v of sums)for(const delta of tiers[stat])next.add(v+delta);
  sums=next;
 }
 return 'Excess '+target/100+' · '+(matches.length?'Possible rolls including initial lines: '+matches.join(', '):'No match. Check sources and rarity.')+' · Estimates allow rounding and do not check slot conflicts.';
}
if(typeof module!=='undefined')module.exports=estimateRolls;
else {
 const [sel,total,other,printed,out]=['affix','sumStat','baseStat','shown','estimate'].map(id=>document.getElementById(id));
 for(const key of Object.keys(tiers))sel.add(new Option(key,key));
 const render=()=>out.textContent=estimateRolls(sel.value,total.value,other.value,printed.value);
 for(const input of [sel,total,other,printed])input.addEventListener('input',render);
 render();
}

function rollValues(frame,stat){
 const label={'CR%':'CRIT Rate','CD%':'CRIT DMG','ER%':'Energy Recharge',EM:'Elemental Mastery'}[stat];
 const raw=frame.stats?.[label]||'';
 const valid=stat==='EM'?/^\d+$/:/^\d+(\.\d+)?%$/;
 return {total:valid.test(raw)?String(raw).replace('%',''):'',other:'',shown:'',...frame.rollInputs?.[stat]};
}
function breakdown(frame){
 const low=/instructor|教官/i.test(frame.artifact||'');
 const budget=low?'Estimated 32–37 total rolls assuming four +16 four-star pieces and one +20 five-star piece.':'Estimated 40–45 total rolls assuming five +20 five-star pieces (8–9 each).';
 const stats={};
 for(const stat of Object.keys(tiers)){
  const {total,other,shown}=rollValues(frame,stat);
  if(shown!=='')stats[stat]=estimateRolls(stat,total,other,shown);
  else if(total===''||other==='')stats[stat]='Unknown allocation · enter total and other sources';
  else stats[stat]='Estimated · '+estimateRolls(stat,total,other,'');
 }
 return {budget,stats};
}
if(typeof module!=='undefined')module.exports.breakdown=breakdown;
