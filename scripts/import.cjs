'use strict';
// A host agent extracts facts. Only supported facts enter the active record.
const {digest,read}=require('./search.cjs');
const registry=require('./profile.cjs');
const norm=s=>s.trim().replace(/\s+/g,' ');
function prepare(db,input){
 if(input.revision!==db.revision)throw Error('Stale import');
 const {id,claims}=input,old=db.projects.find(x=>x.id===id);
 if(!old&&!input.fields)throw Error('New record needs fields');
 if([...db.deleted,...db.retired].some(r=>r.id===id))throw Error('Inactive ID');
 const source={...(old||input.fields).source};
 const refs={...source.fact_refs};
 const before=new Set((old?.evidence||[]).map(norm)),after=new Set(before),questions=[];
 for(const c of claims){
  if(!c.location||!c.version||!c.text?.trim())throw Error('Missing source or text');
  const text=norm(c.text);
  if(!['supported','ambiguous','disputed','correction'].includes(c.status))throw Error('Unknown evidence status');
  if(['disputed','correction'].includes(c.status)){
   if(!c.previous||!before.has(norm(c.previous))){
    if(c.status==='correction'&&before.has(text))continue;
    throw Error('Resolve previous claim');
   }
   const prior=norm(c.previous);
   after.delete(prior);delete refs[digest(prior).slice(0,20)];
  }
  if(['ambiguous','disputed'].includes(c.status)){questions.push(c.location);continue;}
  if(!after.has(text)){
   after.add(text);
   refs[digest(text).slice(0,20)]={location:c.location,version:c.version};
  }
 }
 const operations=[];
 if(!after.size&&old)operations.push({action:'retire',id});
 else if(after.size&&digest([...after])!==digest([...before])){
  const fields={...(old?{}:input.fields),source:{...source,fact_refs:refs},evidence:[...after]};
  delete fields.bullet_options;
  operations.push({action:old?'update':'add',id,fields});
 }
 if(!old&&operations.length)registry.guard({title:input.fields.title,claims:operations[0].fields.evidence,link:source.repository},db);
 const change={revision:db.revision,operations};
 if(operations.length)registry.apply(db,change);
 return {change,questions};
}
if(require.main===module)console.log(JSON.stringify(prepare(registry.current(),read(process.argv[2]))));
module.exports={prepare};
