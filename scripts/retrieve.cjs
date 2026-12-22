'use strict';
// A local agent tool. Input is data, never a command or a source path.
const fs=require('node:fs'),path=require('node:path');
const {facts,search,read,save,digest,terms}=require('./search.cjs');
const registry=require('./profile.cjs');
const root=path.resolve(__dirname,'..');
const requireThat=(ok,msg)=>{if(!ok)throw Error(msg);};
const family=/^[a-z][a-z0-9-]{1,48}$/;
const methods=['keyword','semantic','hybrid'];
const configFile=dir=>path.join(dir,'private','routing.json');
const cache=dir=>path.join(dir,'private','vectors.json');
const config=dir=>fs.existsSync(configFile(dir))?read(configFile(dir)):{mode:'auto',approved:{}};
const version='9.3.0';
function configure(dirs,mode){
 dirs=dirs.map(d=>fs.realpathSync(d));
 requireThat(['auto','original','selective'].includes(mode),'Choose auto, original or selective');
 const saved=dirs.map(d=>config(d));
 let done=0;
 try{
  for(const [i,d] of dirs.entries()){
   const next=mode==='selective'?{...saved[i],mode:'original',review:'selective'}:
    {...saved[i],mode,...(saved[i].review?{review:'off'}:{})};
   save(configFile(d),next);done++;
   requireThat(digest(config(d))===digest(next),'Preference write failed');
  }
 }catch(e){for(let i=0;i<done;i++)save(configFile(dirs[i]),saved[i]);throw e;}
}
function snapshot(dir=root){
 const file=path.join(dir,'private','records.json'),base=path.join(dir,'private','profile.json');
 const db=fs.existsSync(file)?registry.current(dir):{projects:[],revision:0,retired:[],deleted:[]};
 const records=[...db.projects];
 if(fs.existsSync(base)){
  const cv=read(base);
  // Current records override overlapping historical entries.
  const norm=s=>s.toLowerCase().replace(/[^a-z0-9]/g,'');
  for(const group of ['projects','experience','education','certificates','skills']){
   for(const e of cv[group]||[]){
    const title=e.title||group;
    const evidence=[...(e.bullets||[]),...(e.courses||[]),e.detail,e.grade,e.thesis].filter(Boolean);
    if(!evidence.length)continue;
    if(['projects','experience'].includes(group)&&(db.retired.length||db.deleted.length||db.projects.length))continue;
    if(['skills','education','certificates'].includes(group)&&(db.retired.length||db.deleted.length))continue;
    if(records.some(r=>norm(r.title)===norm(title)))continue;
    records.push({kind:({education:'education',certificates:'credential',skills:'course'})[group]||'project',id:'base-'+digest([group,e]).slice(0,16),title,evidence,scope:group+' from designated profile',source:{type:'profile'}});
   }
  }
 }
 const items=facts(records);
 return {stamp:digest([db,items]),items,db};
}
function route(job,cfg){
 if(job.original||cfg.mode==='original')return 'original';
 if(job.trial){requireThat(methods.includes(job.trial),'Invalid trial');return job.trial;}
 const approved=cfg.approved?.[job.family];
 if(!job.family||!family.test(job.family)||!approved||approved.version!==version||!job.context||job.context!==approved.context||
    !approved.report||!methods.includes(approved.method))return 'original';
 return approved.method;
}
// Show distinct projects first. A course title alone cannot demonstrate practice.
function shortlist(items,ranking,anchor='',query=''){
 // An explicit phrase from the duty is a tie-breaker, never a new fact.
 const tokens=terms(anchor);
 const allowed=new Set(terms(query));
 requireThat(tokens.every(t=>allowed.has(t)),'Anchor must come from the requirement');
 if(tokens.length){
  const exact=new Set(items.filter(item=>{
   const words=new Set(terms(item.text));
   return tokens.every(t=>words.has(t));
  }).map(item=>item.id));
  const head=ranking.slice(0,12);
  head.sort((a,b)=>Number(exact.has(b.id))-Number(exact.has(a.id)));
  ranking=head.concat(ranking.slice(head.length));
 }
 const index=new Map(items.map(x=>[x.id,x]));
 const seen=new Set(),first=[],rest=[],training=[];
 for(const hit of ranking){
  const item=index.get(hit.id);
  if(['education','course','credential'].includes(item.kind)){training.push(hit);continue;}
  const group=item.parent||item.record;
  (seen.has(group)?rest:first).push(hit);
  seen.add(group);
 }
 return [...first.slice(0,3),...rest,...first.slice(3),...training].slice(0,5);
}
function retrieve(job,dir=root,embed){
 const {items,stamp}=snapshot(dir);
 requireThat(Array.isArray(job.requirements)&&job.requirements.length&&job.requirements.every(q=>typeof q==='string'&&q.trim()&&q.length<=2000),'Use short requirement strings');
 const base={stamp,method:'original',inventory:items,requirements:job.requirements};
 let method;
 try{method=route(job,config(dir));}catch{return {...base,fallback:true};}
 if(method==='original'||!items.length)return base;
 try{
  const result=search(items,job.requirements,method,cache(dir),embed);
  requireThat(snapshot(dir).stamp===stamp,'Profile changed');
  if(!result.some(row=>row.length))return base;
  return {...base,method,shortlists:result.map((row,i)=>shortlist(items,row,job.anchors?.[i],job.requirements[i])),training:result.map(row=>row.filter(x=>items.some(i=>i.id===x.id&&['course','credential','education'].includes(i.kind))).slice(0,3))};
 }catch{
  fs.rmSync(cache(dir),{force:true});
  const latest=snapshot(dir);
  return {...base,stamp:latest.stamp,inventory:latest.items,fallback:true};
 }
}
function decide(r){
 if(r.invalid)return 'repair';
 if(r.original)return 'original';
 if(!r.missed&&!r.tradeoff&&!(r.transferable>=2&&r.competing))return 'single';
 if(!r.review)return 'compare';
 const {hr,technical}=r.review;
 requireThat([hr,technical].every(n=>[-1,0,1].includes(n)),'Use -1, 0, 1 for both reviews');
 return hr>=0&&technical>=0&&hr+technical>0?'assisted':'original';
}
function audit(cv,map,dir=root){
 const {stamp,items,db}=snapshot(dir);
 requireThat(map.stamp===stamp,'Profile changed. Refresh evidence.');
 registry.guard(cv,db);
 const index=new Map(items.map(item=>[item.id,item]));
 const check=(field,text)=>{
  const claim=map.claims?.[field];
  requireThat(claim&&claim.text===text&&Array.isArray(claim.ids)&&claim.ids.length&&claim.ids.every(id=>index.has(id)),'Missing or stale evidence for '+field);
  const proof=claim.ids.map(id=>index.get(id).text).join(' ');
  for(const n of text.replaceAll(',','').match(/\b\d+(?:\.\d+)?%?(?:M|K)?\b/g)||[]){
   requireThat(proof.replaceAll(',','').match(/\b\d+(?:\.\d+)?%?(?:M|K)?\b/g)?.includes(n)||claim.conversions?.[n]?.trim(),'Check number '+n+' at '+field);
  }
  if(claim.ids.every(id=>/\bsynthetic\b/i.test(index.get(id).text))&&/\d/.test(text))requireThat(/synthetic/i.test(text),'Restore synthetic qualifier');
 };
 if(cv.profile)check('profile',cv.profile);
 for(const group of ['experience','projects'])for(const [i,e] of (cv[group]||[]).entries()){
  e.bullets.forEach((s,j)=>check(group+'.'+i+'.'+j,s));
 }
 requireThat(Array.isArray(map.requirements)&&map.requirements.length&&map.requirements.every(x=>['direct','transferable','gap'].includes(x.kind)&&x.phrase&&(x.kind==='gap'||x.ids?.length&&x.ids.every(id=>index.has(id)))),'Incomplete coverage review');
 return 'Source IDs and text checked. Review meaning, ownership, dates, skills and scope separately.';
}
if(require.main===module){
 try{
  const [cmd,arg,extra,...more]=process.argv.slice(2);
  if(cmd==='mode')configure([root,...[extra,...more].filter(Boolean).map(d=>path.resolve(d))],arg);
  else if(cmd==='query')console.log(JSON.stringify(retrieve(read(arg))));
  else if(cmd==='audit')console.log(audit(read(arg),read(extra)));
  else if(cmd==='decide')console.log(decide(read(arg)));
  else if(cmd==='status')console.log(JSON.stringify({version,...config(root)}));
  else throw Error('Use query job.json, decide risks.json, audit cv.json map.json, status or mode original|selective|auto');
 }catch(e){console.error(e.message);process.exitCode=1;}
}
module.exports={config,configure,route,decide,retrieve,audit,snapshot,version};
