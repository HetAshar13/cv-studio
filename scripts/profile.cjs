'use strict';
// Private profile operations. Use a revision-checked change file prepared by the assistant.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..');
const file=dir=>path.join(dir,'private','records.json');
const read=f=>JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,''));
const clean=s=>s.toLowerCase().normalize('NFKC').replaceAll('**','').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const formats=['project','experience','internship','thesis','skill','course','credential','education','background','preference'];
const fields=['title','kind','dates','source','keywords','evidence','scope','bullet_options','topic_order','aliases','contribution','relevance'];
const str=s=>typeof s==='string'&&s.trim().length>0;
const arr=a=>Array.isArray(a)&&a.every(str);
const check=(ok,message)=>{if(!ok)throw Error(message);};
function validate(db){
 check(Number.isSafeInteger(db.revision)&&db.revision>=1,'Invalid revision.');
 const seen=new Set(),repos=new Set();
 for(const x of [...db.projects,...db.retired,...db.deleted]){
  check(str(x.id)&&/^[a-z0-9][a-z0-9-]*$/.test(x.id)&&!seen.has(x.id),'Duplicate or invalid id '+x.id);seen.add(x.id);
  if(db.deleted.includes(x)){check(Array.isArray(x.signatures)&&x.signatures.every(([n,h])=>Number.isSafeInteger(n)&&n>0&&/^[a-f0-9]{64}$/.test(h)),'Invalid deletion record');continue;}
  check(Object.keys(x).every(k=>k==='id'||fields.includes(k)),'Unknown record field for '+x.id);
  check(str(x.title)&&formats.includes(x.kind)&&str(x.source?.type)&&str(x.scope),'Check title, kind, source.type and scope for '+x.id);
  check(arr(x.evidence)&&x.evidence.length&&arr(x.keywords)&&arr(x.aliases||[])&&arr(x.bullet_options||[]),'Check evidence, keywords, aliases and bullet options for '+x.id);
  check(x.dates==null||str(x.dates),'Invalid dates');
  for(const k of ['contribution','relevance'])if(k in x)check(str(x[k]),'Invalid '+k);
  if(x.source.repository){
   const url=x.source.repository.toLowerCase().replace(/\/$/,'');
   check(/^https:\/\/github\.com\/[\w-]+\/[\w.-]+$/.test(url)&&!repos.has(url),'Duplicate or invalid repository for '+x.id);
   repos.add(url);
  }
 }
 return db;
}
function current(dir=root){return validate(read(file(dir)));}
function signatures(x){
 return [...new Set([x.title,x.source.repository,...(x.aliases||[])].filter(str).map(clean))].filter(s=>s.length>=4).map(s=>[s.split(' ').length,hash(s)]);
}
function guard(cv,db=current()){
 const blocked=[...db.retired.map(x=>({id:x.id,signatures:signatures(x)})),...db.deleted];
 if(!blocked.length)return;
 const {photo,...visible}=cv;
 const text=clean(JSON.stringify(visible)).split(' '),sets=new Map();
 for(const {id,signatures:keys} of blocked){
  for(const [len,digest] of keys){
   if(!sets.has(len)){
    const set=new Set();
    for(let i=0;i+len<=text.length;i++)set.add(hash(text.slice(i,i+len).join(' ')));
    sets.set(len,set);
   }
   check(!sets.get(len).has(digest),'Remove inactive context '+id+' from the application. Review the summary, bullets, headings and links.');
  }
 }
}
function apply(db,change){
 check(change.revision===db.revision,'Stale profile revision. Read active context again before editing.');
 check(Array.isArray(change.operations)&&change.operations.length,'Provide at least one operation.');
 const out=structuredClone(db);
 for(const op of change.operations){
  const {action,id,fields:values}=op;
  check(str(id)&&Object.keys(op).every(k=>['action','id','fields'].includes(k)),'Check operation keys and ID.');
  const active=out.projects.find(x=>x.id===id),retired=out.retired.find(x=>x.id===id);
  if(action==='add'||action==='update'){
   check(values&&Object.keys(values).length>0&&Object.keys(values).every(k=>fields.includes(k)),'Invalid fields.');
   if(action==='add'){
    check(!active&&!retired&&!out.deleted.some(x=>x.id===id),'ID already used. Restore retired items instead.');
    out.projects.push({id,...values});
   }else{
    check(active,'Update expects an active item. Restore first if retired.');
    if(['evidence','source','scope','dates','contribution'].some(k=>k in values)&&!('bullet_options' in values))delete active.bullet_options;
    Object.assign(active,values);
   }
  }else{
   check(values===undefined,'No fields allowed for state changes.');
   if(action==='retire'&&active){out.projects.splice(out.projects.indexOf(active),1);out.retired.push(active);}
   else if(action==='restore'&&retired){out.retired.splice(out.retired.indexOf(retired),1);out.projects.push(retired);}
   else if(action==='delete'&&(active||retired)){
    const list=active?out.projects:out.retired,item=active||retired;
    list.splice(list.indexOf(item),1);
    out.deleted.push({id,signatures:signatures(item)});
   }else throw Error('Unknown action, ID or incompatible state for '+id);
  }
 }
 out.revision++;
 out.lastChanged=new Date().toISOString();
 return validate(out);
}
function commit(change,mirrors){
 const paths=[...new Set([root,...mirrors].map(x=>fs.realpathSync(x)))].map(file).sort();
 const locks=[],pending=[],done=[];
 try{
  for(const f of paths){
   const lock=f+'.lock';fs.closeSync(fs.openSync(lock,'wx'));locks.push(lock);
  }
  const bytes=fs.readFileSync(file(root));
  const next=apply(current(),change);
  // Remove derived data before replacing either source.
  for(const f of paths)fs.rmSync(path.join(path.dirname(f),'vectors.json'),{force:true});
  for(const f of paths)fs.rmSync(path.join(path.dirname(f),'plan-vectors.json'),{force:true});
  const updated=Buffer.from(JSON.stringify(next,null,2)+'\n');
  for(const f of paths){
   check(fs.readFileSync(f).equals(bytes),'Divergent profile. Reconcile before syncing '+f);
   const tmp=f+'.'+crypto.randomUUID()+'.tmp';
   pending.push({tmp,f});fs.writeFileSync(tmp,updated,{flag:'wx',mode:0o600});
   validate(read(tmp));
  }
  try{
   for(const {tmp,f} of pending){fs.renameSync(tmp,f);done.push(f);}
   for(const f of paths)check(fs.readFileSync(f).equals(updated),'Save verification failed.');
  }catch(e){for(const f of done)fs.writeFileSync(f,bytes);throw e;}
  console.log('Saved revision '+next.revision+' in '+paths.length+' matching profile(s).');
 }finally{
  for(const {tmp} of pending)if(fs.existsSync(tmp))fs.unlinkSync(tmp);
  for(const lock of locks)fs.unlinkSync(lock);
 }
}
// The renderer and exported HTML never receive the library.
function checkDraft(cv,dir=root){
 if(fs.existsSync(file(dir)))guard(cv,current(dir));
}
function init(dir=root){
 const f=file(dir);
 fs.mkdirSync(path.dirname(f),{recursive:true,mode:0o700});
 fs.writeFileSync(f,JSON.stringify({revision:1,projects:[],retired:[],deleted:[]},null,2)+'\n',{flag:'wx',mode:0o600});
 return current(dir);
}
if(require.main===module){
 try{
  const [cmd,arg,...more]=process.argv.slice(2);
  if(cmd==='init'){init();console.log('Created private/records.json');return;}
  if(!fs.existsSync(file(root)))throw Error('Initialize with node scripts/profile.cjs init');
  const db=current();
  if(cmd==='active')console.log(JSON.stringify({revision:db.revision,records:db.projects},null,2));
  else if(cmd==='list')console.log(JSON.stringify({revision:db.revision,active:db.projects.map(x=>[x.id,x.kind,x.title]),retired:db.retired.map(x=>[x.id,x.title]),deleted:db.deleted.map(x=>x.id)},null,2));
  else if(cmd==='show'){
   const x=db.projects.find(x=>x.id===arg);check(x,'No active item with that ID.');console.log(JSON.stringify(x,null,2));
  }else if(cmd==='apply'&&arg)commit(read(arg),more);
  else if(cmd==='check'&&arg){guard(read(arg),db);console.log('No inactive identifiers found.');}
  else throw Error('Use init, active, list, show ID, check draft.json or apply changes.json [other-installation ...]');
 }catch(e){console.error(e.message);process.exitCode=1;}
}
module.exports={init,current,apply,guard,validate,checkDraft};
