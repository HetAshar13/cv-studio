'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {prepare}=require('../scripts/import.cjs');
const {decide,route,configure,audit,retrieve,snapshot,version}=require('../scripts/retrieve.cjs');
const {read,save,terms,facts,search}=require('../scripts/search.cjs');
const {evaluate}=require('../scripts/gate.cjs');
const registry=require('../scripts/profile.cjs');
const item={title:'Dispatch',keywords:['SQL'],kind:'project',scope:'Exercise',source:{type:'Notes'}};
const claim={status:'supported',location:'report p3',version:'1',text:'Checked 40 synthetic orders.'};
function fixture(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'studio-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const file=path.join(dir,'private','records.json');
 registry.init(dir);
 function apply(ops){
  const db=read(file);
  save(file,registry.apply(db,{revision:db.revision,operations:ops}));
 }
 const create={revision:1,id:'dispatch',fields:item,claims:[claim]};
 apply(prepare(read(file),create).change.operations);
 return {dir,file,apply,create};
}
const job={requirements:['synthetic orders'],trial:'keyword'};
test('technical tokens and term boundaries',()=>{
 assert.deepEqual(terms('C++ C# SQL CI/CD'),['c++','c#','sql','ci','cd']);
 const a=facts([{...item,id:'a',evidence:['C++','C++','C#']}]);
 assert.equal(a.length,2);
 assert.equal(search(a,['C#'])[0].length,1);
 assert.deepEqual(search(a,['astronomy']),[[]]);
});
test('new clone is empty, then uses its own profile',t=>{
 const {dir,file}=fixture(t);fs.unlinkSync(file);
 assert.deepEqual(snapshot(dir).items,[]);
 save(path.join(dir,'private','profile.json'),{projects:[{title:'Painting',bullets:['Drew portraits']}]});
 assert.equal(snapshot(dir).items[0].text,'Drew portraits');
});
test('reimport, conflict and stale write',t=>{
 const {file,create}=fixture(t),db=read(file);
 assert.throws(()=>prepare(db,create),/Stale/);
 const inp={...create,revision:2};
 assert.deepEqual(prepare(db,inp).change.operations,[]);
 const {change,questions}=prepare(db,{...inp,claims:[{...claim,status:'disputed',previous:claim.text,text:'70 orders'},{...claim,text:'Measured cost'}]});
 assert.equal(questions.length,1);
 assert.deepEqual(registry.apply(db,change).projects[0].evidence,['Measured cost']);
 assert.throws(()=>registry.apply(registry.apply(db,change),change),/Stale/);
});
test('audit rejects false counts, altered wording and wrong qualifiers',t=>{
 const {dir}=fixture(t),s=snapshot(dir),ids=[s.items[0].id];
 const map={stamp:s.stamp,requirements:[{phrase:'orders',kind:'direct',ids}],claims:{}};
 const check=text=>{map.claims.profile={text,ids};audit({profile:text},map,dir);};
 check(claim.text);
 assert.throws(()=>audit({profile:'Other'},map,dir));
 assert.throws(()=>check('Checked 40 orders'));
 assert.throws(()=>check('Checked 90 synthetic orders'));
});
test('retire, restore, delete, restart and stale draft',t=>{
 const {dir,apply,file,create}=fixture(t),before=retrieve(job,dir);
 const action=a=>apply([{action:a,id:'dispatch'}]);
 action('retire');assert.equal(retrieve(job,dir).inventory.length,0);
 assert.throws(()=>audit({},before,dir),/changed/);
 action('restore');assert.equal(snapshot(dir).items.length,1);
 action('delete');assert.deepEqual(snapshot(dir).items,[]);
 assert.throws(()=>prepare(read(file),{...create,revision:5}),/Inactive/);
});
test('missing model and bad cache return the current original inventory',t=>{
 const {dir}=fixture(t),orig=retrieve({...job,original:true},dir);
 const broken=()=>{throw Error('timeout');};
 for(const value of [false,true]){
  if(value)fs.writeFileSync(path.join(dir,'private','vectors.json'),'{');
  const r=retrieve({...job,trial:'hybrid'},dir,broken);
  assert.equal(r.method,'original');assert.deepEqual(r.inventory,orig.inventory);
 }
});
test('failed mirrored preference write recovers first client',t=>{
 const {dir}=fixture(t),other=fixture(t).dir;
 fs.mkdirSync(path.join(other,'private','routing.json'));
 assert.throws(()=>configure([dir,other],'original'));
 assert.equal(retrieve(job,dir).method,'keyword');
});
test('original never loads embeddings, even for explicit trials',t=>{
 const {dir}=fixture(t);
 configure([dir],'original');let called=false;
 const r=retrieve({...job,trial:'semantic'},dir,()=>{called=true;});
 assert.equal(called,false);assert.equal(r.method,'original');
 configure([dir],'auto');assert.equal(retrieve(job,dir).method,'keyword');
});
test('family, version and context must match',()=>{
 const cfg={approved:{bi:{version,method:'hybrid',context:'a',report:'local'}}};
 assert.equal(route({family:'bi',context:'a'},cfg),'hybrid');
 for(const x of [{family:'mixed',context:'a'},{family:'bi',context:'b'},{}])assert.equal(route(x,cfg),'original');
 cfg.approved.bi.version='old';assert.equal(route({family:'bi',context:'a'},cfg),'original');
});
test('decision rules reject invalid, ties and split judgments',()=>{
 assert.equal(decide({invalid:true}),'repair');
 assert.equal(decide({transferable:2}),'single');
 assert.equal(decide({transferable:2,competing:true}),'compare');
 assert.equal(decide({tradeoff:true}),'compare');
 for(const [hr,technical,result] of [[0,0,'original'],[1,-1,'original'],[0,1,'assisted']])
  assert.equal(decide({missed:true,review:{hr,technical}}),result);
});
test('no promotion on safety failure, tie, slowdown or coverage loss',()=>{
 const run={valid:true,originalMs:100,candidateMs:100,hr:0,technical:0,originalPriorities:['a'],candidatePriorities:['a']};
 const r={method:'hybrid',family:'bi',context:'a',safetyPassed:true,resourcesReviewed:true,jobs:['x','y','z'].map(id=>({id,heldOut:true,runs:[run,run,run]}))};
 const ok=()=>evaluate(r).approved;
 assert.equal(ok(),false);run.hr=1;assert.ok(ok());run.candidateMs=106;assert.equal(ok(),false);
 run.candidateMs=80;run.hr=0;assert.ok(ok());run.candidatePriorities=[];assert.equal(ok(),false);
 run.candidateMs=100;run.candidatePriorities=['a','b'];assert.ok(ok());r.safetyPassed=false;assert.equal(ok(),false);
});
test('real local multilingual model', {skip:!process.env.CV_TEST_MODEL},()=>{
 const a=[{title:'A',text:'Heating energy consumption',id:'a'},{title:'B',text:'Sales orders',id:'b'}];
 assert.equal(search(a,['consumo energetico'],'hybrid')[0][0].id,'a');
});
