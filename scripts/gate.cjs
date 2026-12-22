'use strict';
// Consume measured paired trials. This command never generates its own ratings.
const {version}=require('./retrieve.cjs');
const {digest,read,save}=require('./search.cjs');
const path=require('node:path');
const median=a=>[...a].sort((a,b)=>a-b)[Math.floor(a.length/2)];
function evaluate(r){
 const fail=reason=>({approved:false,reason});
 if(!r||!['keyword','semantic','hybrid'].includes(r.method)||!r.context||!r.family||
    !/^[a-z][a-z0-9-]{1,48}$/.test(r.family)||r.safetyPassed!==true||r.resourcesReviewed!==true)return fail('configuration or safety');
 if(!Array.isArray(r.jobs)||r.jobs.length!==3||new Set(r.jobs.map(j=>j.id)).size!==3)return fail('three unseen jobs required');
 const ratios=[];
 let quality=0,consistent=0,speed=0;
 for(const j of r.jobs){
  if(!j.id||j.heldOut!==true||j.runs?.length!==3)return fail('incomplete trials');
  let wins=0;
  const times=[];
  for(const t of j.runs){
   if(t.valid!==true||![t.hr,t.technical].every(n=>[0,1].includes(n)))return fail('quality loss or unknown');
   if(t.hr||t.technical)wins++;
   if(![t.originalMs,t.candidateMs].every(n=>Number.isFinite(n)&&n>0))return fail('missing time');
   times.push(t.candidateMs/t.originalMs);
   if(![t.originalPriorities,t.candidatePriorities].every(Array.isArray))return fail('coverage missing');
  }
  const stable=key=>new Set(j.runs[0][key].filter(p=>j.runs.every(t=>t[key].includes(p))));
  const a=stable('originalPriorities'),b=stable('candidatePriorities');
  if([...a].some(p=>!b.has(p)))return fail('lost stable priority');
  if(median(times)>1.15)return fail('job slowdown');
  ratios.push(...times);
  if(wins>=2)quality++;
  if(b.size>a.size)consistent++;
  if(median(times)<=.9)speed++;
 }
 if(median(ratios)>1.05)return fail('family slowdown');
 if(quality<2&&consistent<2&&!(speed>=2&&median(ratios)<=1))return fail('no demonstrated benefit');
 return {approved:true,quality,consistent,speed,medianRatio:median(ratios)};
}
if(require.main===module){
 const input=read(process.argv[2]),result=evaluate(input);
 console.log(JSON.stringify(result));
 if(process.argv[3]==='--apply'){
  const f=path.join(__dirname,'../private/routing.json');
  const cfg=require('node:fs').existsSync(f)?read(f):{mode:'auto',approved:{}};
  if(result.approved)cfg.approved[input.family]={method:input.method,context:input.context,version,report:digest(input)};
  else if(input.safetyPassed!==true)cfg.approved={};
  else delete cfg.approved[input.family];
  save(f,cfg);
 }
}
module.exports={evaluate};
