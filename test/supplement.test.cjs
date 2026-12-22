'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {suggest,consider}=require('../scripts/supplement.cjs');
const {configure}=require('../scripts/retrieve.cjs');
const {init,apply}=require('../scripts/profile.cjs');
const {save}=require('../scripts/search.cjs');
const sample=require('../example.json');
function setup(t,proof=['Built a dbt model on Linux.']){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'studio-test-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const file=path.join(dir,'private','records.json');
 const db=init(dir);
 const fields={title:sample.projects[0].title,source:{type:'test'},keywords:['Kubernetes'],scope:'Exercise',kind:'project',evidence:proof};
 const active=apply(db,{revision:1,operations:[{action:'add',id:'delivery',fields}]});
 save(file,active);
 const cv=structuredClone(sample),job='Use Linux for pipeline integration';
 const suggestions=suggest(cv,job,dir).suggestions;
 const p={ticket:suggestions[0]?.ticket,bullet:1,after:'model',insert:' on Linux',hr:0,technical:1,verified:true};
 return {cv,job,dir,file,active,p,suggestions};
}
test('insertion preserves every other byte of the input fields and does not load embeddings',t=>{
 const {cv,job,dir,p}=setup(t);
 const result=consider(cv,job,p,dir);
 assert.equal(result.decision,'supplement',result.reason);
 const expected=structuredClone(sample);
 expected.projects[0].bullets[1]=expected.projects[0].bullets[1].replace('model','model on Linux');
 assert.deepEqual(result.cv,expected);
 assert.deepEqual(cv,sample);
 assert.equal(require.cache[require.resolve('../scripts/semantic.cjs')],undefined);
 assert.deepEqual(fs.readdirSync(path.join(dir,'private')),['records.json']);
});
test('generic overlap, tags, negation, already covered and unselected records give no actionable result',t=>{
 const {cv,dir}=setup(t,['Translating device control requests into automation rules.','No live AWS deployment.','Practised Python with dbt.','No Kubernetes.']);
 for(const job of ['Translating business requirements into design documents','AWS','Kubernetes','Python','dbt','🧪','x'.repeat(24001)])
  assert.equal(suggest(cv,job,dir).decision,'original',job);
 cv.projects=[];
 assert.equal(suggest(cv,'device control',dir).decision,'original');
});
test('explicit opt out, broken config and unavailable source all fail closed',t=>{
 const {cv,dir,job,p,file}=setup(t);
 assert.equal(suggest(cv,job,dir,{original:true}).decision,'original');
 configure([dir],'original');
 assert.equal(consider(cv,job,p,dir).decision,'original');
 configure([dir],'auto');
 fs.writeFileSync(path.join(dir,'private','routing.json'),'x');
 assert.equal(suggest(cv,job,dir).decision,'original');
 fs.unlinkSync(path.join(dir,'private','routing.json'));
 fs.unlinkSync(file);
 assert.equal(suggest(cv,job,dir).decision,'original');
});
test('ticket expires on changes to the draft, vacancy, source or active set',t=>{
 const {cv,job,p,file,dir,active}=setup(t);
 assert.equal(consider({...cv,headline:'Other'},job,p,dir).decision,'original');
 assert.equal(consider(cv,job+' today',p,dir).decision,'original');
 save(file,{...active,revision:active.revision+1});
 assert.equal(consider(cv,job,p,dir).decision,'original');
 save(file,apply(active,{revision:active.revision,operations:[{action:'retire',id:'delivery'}]}));
 assert.equal(suggest(cv,job,dir).decision,'original');
});
test('ties, negative scores, missing review and disguised edits all keep the original',t=>{
 const {cv,job,p,dir}=setup(t);
 for(const patch of [{verified:false},{hr:-1},{technical:0},{technical:-1,hr:1},{ticket:'bad'},{after:'absent'},{bullet:2},{after:'dbt'},
 {insert:' on Linux at 10 sites'},{insert:' on Linux with AWS'},{insert:' on Linux in production'},{insert:' on **Linux**'},{insert:' on Linux\n'}, {insert:' on Linux and design'}]){
  const r=consider(cv,job,{...p,...patch},dir);
  assert.equal(r.decision,'original',JSON.stringify(patch));
  assert.deepEqual(r.cv,sample);
 }
});
test('different experiments and a different repository cannot share an insertion',t=>{
 for(const fact of ['A separate dbt prototype ran on Linux.','A synthetic dbt test ran on Linux.']){
  const {cv,job,dir,p}=setup(t,[fact]);
  assert.equal(consider(cv,job,p,dir).decision,'original');
  cv.projects[0].link='https://github.com/example/other';
  assert.equal(suggest(cv,job,dir).decision,'original');
 }
});
test('extra lines in either layout reject a supported phrase',t=>{
 const phrase='Linux servers running scheduled incremental reconciliation pipelines for dispatch';
 const {cv,dir,job,p}=setup(t,['Built a dbt model on '+phrase+'.']);
 const r=consider(cv,job,{...p,insert:' on '+phrase},dir);
 assert.equal(r.decision,'original');
 assert.match(r.reason,/layout|wrapping/);
});
test('only two distinct entries, deterministically ranked',t=>{
 const {cv,dir,file,active}=setup(t);
 const base=active.projects[0];
 for(const [i,tool] of ['Terraform','Jupyter','Docker'].entries()){
  const title='Exercise '+i;
  active.projects.push({...base,id:'demo-'+i,title,evidence:['Tested dbt in '+tool]});
  cv.projects.push({title,bullets:['Checked dbt models.']});
 }
 save(file,active);
 const run=()=>suggest(cv,'Linux Terraform Jupyter Docker',dir).suggestions;
 const hits=run();
 assert.equal(hits.length,2);
 assert.notEqual(hits[0].index,hits[1].index);
 assert.deepEqual(hits,run());
});
test('a shared verb does not bridge unrelated tasks',t=>{
 const {cv,dir}=setup(t,['Translating parcel routes into delivery schedules with dbt.']);
 assert.equal(suggest(cv,'Translating business requirements into technical specifications',dir).decision,'original');
});
test('a single off-topic technology or unqualified prototype does not change a bullet',t=>{
 for(const text of ['An unrelated prototype used dbt on Linux.','A simulation in Linux generated sensor signals.']){
  const {cv,dir,job}=setup(t,[text]);
  assert.equal(suggest(cv,job,dir).decision,'original');
 }
});
test('a dashboard tool name cannot be split across unrelated contexts',t=>{
 const {cv,dir}=setup(t,['Built a dbt table for Power BI.']);
 cv.experience=[];
 cv.profile='Planned power generation and delivered BI reports.';
 const hits=suggest(cv,'Power BI reporting',dir).suggestions;
 assert.equal(hits.length,1);
 const p={verified:true,hr:1,technical:1,ticket:hits[0].ticket,bullet:1,after:'model',insert:' for BI'};
 assert.equal(consider(cv,'Power BI reporting',p,dir).decision,'original');
});
