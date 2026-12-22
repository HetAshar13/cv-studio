'use strict';
// Review an existing draft. Search only facts belonging to its selected entries.
const fs=require('node:fs'),path=require('node:path');
const {performance}=require('node:perf_hooks');
const {bm25,terms,digest,read}=require('./search.cjs');
const {snapshot,config,version}=require('./retrieve.cjs');
const {guard}=require('./profile.cjs');
const root=path.resolve(__dirname,'..');
const plain=s=>s.replaceAll('**','').trim().normalize('NFKC').toLowerCase();
const url=s=>plain(s||'').replace(/\/$/,'');
const skip=new Set((
 'ability generated human across analysis automation building built business check collaboration complex data ' +
 'delivery design develop documents engineer engineering experience framework full good help ' +
 'implementing including information issues join key knowledge large maintain management managing ' +
 'methods model models monitoring new operations performance planning plans problem process ' +
 'processing production programs project projects quality reports requirements results review ' +
 'role service services skills software solution solutions strong support system systems tasks ' +
 'team teams technical techniques technologies technology test testing tests time tools training ' +
 'translating understanding using well work working years ').trim().split(' '));
const keys=s=>[...new Set(terms(s).filter(w=>!skip.has(w)&&!(/^\d+$/.test(w))&&(w.length>=3||/^(bi|c#|r|ci|cd|s3)$/.test(w))))];
const specific=/^(?:sql|pyspark|dbt|duckdb|terraform|iam|kms|s3|aws|spark|postgresql|sqlite|powerbi|pandas|polars|langgraph|sqlglot|pytorch|docker|slurm|linux|pytest|github|jupyter|seaborn|statsmodels|numpy|huggingface|llms?|gpu|parquet|dax|excel|tableau|kafka|airflow|javascript|python|typescript|grafana|kubernetes|snowflake|databricks|matlab|azure|git|mysql|refit)$/;
const affirmative=text=>text.split(/(?<=[.!?])\s+/).filter(s=>!/\b(?:no|never|not|failed|cannot|unverified|unconfirmed|excluded|unsupported|without|planned|pending|hypothetical|proposed|uncertain)\b/i.test(s));
const tokens=s=>plain(s).match(/[\p{L}\d]+(?:\+\+|#)?/gu)||[];
function compatible(bullet,sentence){
 return bullet.split(/(?<=[.!?])\s+/).some(part=>sameScope(part,sentence));
}
function sameScope(bullet,sentence){
 for(const qualifier of ['synthetic','simulated','simulation','prototype','fictional','virtual','collaborator']){
  if(plain(sentence).includes(qualifier)&&!plain(bullet).includes(qualifier))return false;
 }
 const counts=s=>s.replaceAll(',','').match(/\b\d+(?:\.\d+)?\b/g)||[];
 const a=counts(bullet),b=counts(sentence);
 if(a.length&&b.length&&!a.some(x=>b.includes(x)))return false;
 const words=new Set(keys(sentence));
 return keys(bullet).some(w=>words.has(w));
}
function entries(cv,db){
 const result=new Map(),ambiguous=new Set();
 for(const group of ['experience','projects'])for(const [i,e] of (cv[group]||[]).entries()){
  const matches=db.projects.filter(r=>{
   if((group==='experience'?!['experience','internship'].includes(r.kind):!['project','thesis'].includes(r.kind)))return false;
   if(e.link)return url(e.link)===url(r.source.repository);
   if(r.kind==='thesis'&&/^msc thesis\b/i.test(e.title))return true;
   return [r.title,...(r.aliases||[])].some(t=>plain(t)===plain(e.title));
  });
  if(matches.length!==1)continue;
  const id=matches[0].id;
  if(result.has(id))ambiguous.add(id);
  result.set(id,{group,index:i,entry:e});
 }
 for(const id of ambiguous)result.delete(id);
 return result;
}
const stay=reason=>({decision:'original',reason,suggestions:[]});
function suggest(cv,posting,dir=root,options={}){
 const start=performance.now(),expired=()=>performance.now()-start>250;
 try{
  if(options.original||config(dir).mode!=='auto')return stay('disabled');
  if(!posting.trim()||posting.length>24000)return stay('empty or oversized posting');
  const {db,items,stamp}=snapshot(dir);
  guard(cv,db);
  const selected=entries(cv,db);
  const docs=items.filter(x=>selected.has(x.parent||x.record)&&x.text.length<=750);
  if(!docs.length||docs.length>1000||expired())return stay('no eligible records or budget');
  const proof=[cv.profile,...[...cv.experience,...cv.projects].flatMap(x=>x.bullets)];
  const used=new Set(terms(proof.join(' ')));
  const hasPowerBI=proof.some(s=>/\bpower bi\b/i.test(s));
  const lines=posting.split(/[\n;!?]+|\.\s+/).map(s=>s.trim()).filter(Boolean).slice(0,60);
  const phrases=docs.map(x=>affirmative(x.text).join(' '));
  const words=phrases.map(text=>new Set(keys(text))),rank=bm25(phrases);
  const best=new Map(),context=digest([cv,posting]);
  for(const line of lines){
   if(expired())return stay('budget');
   const request=keys(line).slice(0,48);
   const missing=request.filter(w=>!used.has(w));
   // Power consumption and BI in separate sentences do not demonstrate Power BI.
   if(!hasPowerBI&&/\bpower bi\b/i.test(line)){
    for(const word of ['power','bi'])if(!missing.includes(word))missing.push(word);
   }
   if(!missing.length)continue;
   const scores=rank(request.join(' '));
   docs.forEach((fact,i)=>{
    const added=missing.filter(w=>words[i].has(w));
    if(added.includes('bi')&&/\bpower bi\b/i.test(line)&&!/\bpower bi\b/i.test(phrases[i]))return;
    if(!added.length||!scores[i])return;
    // A single generic word is too weak. Require a known technology or an adjacent pair.
    const phrase=terms(phrases[i]).join(' ');
    const pair=request.some((w,j)=>j>0&&added.includes(w)&&added.includes(request[j-1])&&
     (' '+phrase+' ').includes(' '+request[j-1]+' '+w+' '));
    if(!pair&&!added.some(w=>specific.test(w)))return;
    const record=fact.parent||fact.record;
    const {group,index,entry}=selected.get(record);
    const score=scores[i]+added.length;
    const related=entry.bullets.flatMap((bullet,k)=>affirmative(fact.text).some(sentence=>
     compatible(bullet,sentence)&&added.some(w=>keys(sentence).includes(w)))?[k]:[]);
    if(!related.length)return;
    const ticket=digest([version,stamp,context,group,index,fact.id,line]);
    if((best.get(record)?.score??0)>=score)return;
    best.set(record,{ticket,group,index,title:entry.title,requirement:line,added,related,source:fact,score});
   });
  }
  if(expired())return stay('budget');
  const suggestions=[...best.values()].sort((a,b)=>b.score-a.score).slice(0,2).map(({score,...rest})=>rest);
  return suggestions.length?{decision:'review',suggestions}:stay('no specific gap');
 }catch{return stay('unavailable evidence or configuration');}
}
// Only one evidence-backed insertion. The caller cannot replace or reorder a bullet.
function consider(cv,posting,p,dir=root){
 const original=reason=>({decision:'original',reason,cv});
 try{
  if(p?.verified!==true||![0,1].includes(p.hr)||![0,1].includes(p.technical)||!(p.hr+p.technical))return original('no joint benefit');
  const hit=suggest(cv,posting,dir).suggestions.find(h=>h.ticket===p.ticket);
  if(!hit)return original('unavailable or stale');
  const {group,index,source,added}=hit;
  const next=structuredClone(cv),bullets=next[group][index].bullets;
  const {bullet,after,insert}=p;
  if(!hit.related.includes(bullet)||!Number.isInteger(bullet)||!bullets[bullet]||typeof after!=='string'||!after.trim()||
     typeof insert!=='string'||insert.length>90||!/^[ ,(][\p{L}\d +,#()/-]+$/u.test(insert)||insert.trim().split(/\s+/).length>12)return original('invalid edit');
  const old=bullets[bullet],pos=old.indexOf(after)+after.length;
  if(!/^(?: |, )/.test(insert)||/  |^ ,|[,-]$/.test(insert)||insert.endsWith(' ')||old.split(after).length!==2||!/^[\s.,;:)]|^$/.test(old.slice(pos))||old.slice(0,pos).split('**').length%2===0)return original('ambiguous placement');
  // Keep only affirmative sentences. A caveat elsewhere still requires scope review.
  const positive=affirmative(source.text);
  const currentClause=old.slice(0,pos).split(/(?<=[.!?])\s+/).at(-1)+old.slice(pos).split(/(?<=[.!?])\s+/)[0];
  const words=tokens(insert);
  const prefix=/^(?:using|on|in|via|for|with|from|into|under|during|including|through|and)$/;
  const phrase=words.slice(prefix.test(words[0])?1:0).join(' ');
  // Require a contiguous phrase from the same sentence as an existing bullet term.
  if((added.includes('bi')&&added.includes('power')&&!/\bpower bi\b/i.test(insert))||
    !added.some(w=>words.includes(w))||!positive.some(s=>
    (' '+tokens(s).join(' ')+' ').includes(' '+phrase+' ')&&sameScope(currentClause,s))||
    (insert.match(/\(/g)||[]).length!==(insert.match(/\)/g)||[]).length||
    /(?:^|\W)[0-9]|(?:^|\W)(?:no|never|not|without|only|all|zero|one|two|three|four|five|six|seven|eight|nine|ten|production|deployed|million|billion|hundred|thousand|doubled|saved|reduced|improved|increased)\b/i.test(insert))
   return original('unsupported insertion');
  const revised=old.slice(0,pos)+insert+old.slice(pos);
  if(revised.split(/\s+/).length>39)return original('length');
  bullets[bullet]=revised;
  const build=require('./build.cjs'),page=build.loadPage();
  const assets=build.embedded(page,'assets');
  for(const ats of [false,true]){
   const before=build.compose(cv,assets,ats),trial=build.compose(next,assets,ats);
   if(before.problems.length||trial.problems.length)return original('layout');
   const a=before.wraps,b=trial.wraps;
   if(a.length!==b.length||b.some((w,i)=>w.lines.length>a[i].lines.length||w.ratio<Math.min(.5,a[i].ratio)-.001))return original('wrapping');
  }
  const last=suggest(cv,posting,dir).suggestions.find(x=>x.ticket===p.ticket);
  if(!last)return original('stale during fit');
  return {decision:'supplement',cv:next,source:source.id,field:group+'.'+index+'.'+bullet};
 }catch{return original('validation failed');}
}
if(require.main===module){
 try{
  const [cmd,input,job,proposal,destination]=process.argv.slice(2);
  const cv=read(input),posting=fs.readFileSync(job,'utf8');
  if(cmd==='suggest')console.log(JSON.stringify(suggest(cv,posting)));
  else if(cmd==='consider'&&destination&&/\.json$/i.test(destination)){
   const {cv:chosen,...report}=consider(cv,posting,read(proposal));
   if(report.decision==='supplement')fs.writeFileSync(destination,JSON.stringify(chosen,null,2)+'\n',{mode:0o600,flag:'wx'});
   console.log(JSON.stringify(report));
  }else throw Error('Use suggest draft.json posting.txt or consider draft.json posting.txt proposal.json fresh.json');
 }catch(e){console.error(e.message);process.exitCode=1;}
}
module.exports={suggest,consider};
