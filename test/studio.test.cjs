'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {compose,embedded,parseCV}=require('../src/engine.cjs');
const {loadPage,generate,writeFiles}=require('../scripts/build.cjs');
const sample=require('../example.json');
const page=loadPage(),assets=embedded(page,'assets');
const copy=()=>structuredClone(sample);

test('demo matches fresh output and carries only the sample and fonts',()=>{
 const r=generate(sample,page,'Sample-CV');
 assert.equal(fs.readFileSync(path.join(__dirname,'../cv-studio.html'),'utf8'),r.html);
 assert.deepEqual(embedded(r.html,'master'),sample);
 assert.deepEqual(Object.keys(assets).sort(),['families','fontLicense','fonts','karlaLicense']);
 assert(!sample.photo);
 assert(!r.pdf.equals(r.ats));
 for(const bytes of [r.pdf,r.ats]){
  assert(bytes.includes('%PDF-1.6'));
  assert(bytes.includes('/Count 1'));
  assert(bytes.includes('/MediaBox [0 0 594.96 841.92]'));
  assert(bytes.includes('mailto:riley@example.com'));
  assert(!bytes.includes('/Subtype /Image'));
 }
});
test('alternate settings survive a round trip without changing defaults',()=>{
 for(const font of ['DejaVu Serif','DejaVu Sans']){
  const c=copy();
  c.design={font,scale:102,sidebar:'right',accent:'#264259',
    main:['projects','experience','education'],side:['skills','certificates','languages']};
  const r=generate(c,page,'A');
  assert.deepEqual(embedded(r.html,'master'),c);
  assert(r.pdf.includes('/'+font.replaceAll(' ','')));
  assert(!sample.design);
 }
});
test('previous applicant content is removed from the next editable copy',()=>{
 const c=copy();c.name='Morgan Lee';c.contact.email='morgan@example.com';
 const r=generate(c,generate(sample,page,'A').html,'B');
 assert(!r.html.includes(sample.contact.email));
 assert(!r.html.includes(sample.name));
 assert.equal(embedded(r.html,'master').name,c.name);
});
test('invalid layouts, unsupported text and broken inputs fail clearly',()=>{
 for(const d of [{scale:120},{font:'unknown'},{accent:'#FFFFFF'},{sidebar:'middle'},{main:['projects','projects','education']}]){
  assert.throws(()=>compose({...sample,design:d},assets),/Design/);
 }
 assert.throws(()=>compose({...sample,profile:'**oops'},assets),/bold/);
 assert.throws(()=>compose({...sample,profile:'Word '.repeat(350)},assets),/Sidebar/);
 assert.throws(()=>compose({...sample,name:'A'.repeat(500)},assets),/column width/);
 assert.throws(()=>parseCV('{"name":"Incomplete"}'),/Missing/);
 assert.throws(()=>compose({...sample,photo:{size:100,data:'/9j/AAAA'}},assets),/JPEG/);
});
test('contact rows may be omitted and project links are validated',()=>{
 const c=copy();for(const k of Object.keys(c.contact))c.contact[k]='';
 c.projects[0].link='https://example.com/overview';
 const r=generate(c,page,'Portfolio');
 for(const b of [r.pdf,r.ats]){
  assert(b.includes('https://example.com/overview'));
  assert(!b.includes('mailto:'));
 }
 c.projects[0].link='file:///not-allowed';
 assert.throws(()=>compose(c,assets),/HTTPS/);
});
test('exports are protected against accidental overwrites',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'studio-test-'));
 try{
  const args=[path.resolve(__dirname,'../example.json'),path.join(dir,'Test.pdf')];
  writeFiles(...args);
  assert.deepEqual(fs.readdirSync(dir).sort(),['Test-ATS.pdf','Test.html','Test.json','Test.pdf']);
  assert.throws(()=>writeFiles(...args),/already exists/);
 }finally{
  for(const name of fs.readdirSync(dir))fs.unlinkSync(path.join(dir,name));
  fs.rmdirSync(dir);
 }
});
const {init,current,apply,guard,checkDraft}=require('../scripts/profile.cjs');

test('both layouts keep clean line endings and aligned bullets across fonts',()=>{
 for(const font of ['Karla','DejaVu Sans','DejaVu Serif']){
  for(const ats of [false,true]){
   const c=copy();
   c.design={font,sidebar:'right'};
   const {wraps,problems}=compose(c,assets,ats);
   assert.deepEqual(problems,[]);
   assert(wraps.some(w=>w.key==='bullet'));
   for(const w of wraps){
    assert(w.lines.every(line=>!(/^[|·]|[|·]$/.test(line))));
    assert(w.count>=2);
    if(w.key==='bullet')assert.equal(w.start,ats?38:17.5);
    if(w.justify)assert(w.gaps.slice(0,-1).every(g=>g>=-.4&&g<2.4));
   }
  }
 }
});

test('rejects broken spacing and list separators before creating files',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'studio-spacing-'));
 const src=path.join(dir,'draft.json');
 t.after(()=>{fs.unlinkSync(src);fs.rmdirSync(dir);});
 for(const value of ['Reports |','SQL | '+'W'.repeat(18)+' | Forecasts']){
  const c=copy();c.skills[0].detail=value;
  fs.writeFileSync(src,JSON.stringify(c));
  assert.throws(()=>writeFiles(src,path.join(dir,'resume.pdf')),/separator|short line|word spacing/);
  assert.deepEqual(fs.readdirSync(dir),['draft.json']);
 }
});

test('private context starts empty and protects changes from stale drafts',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'studio-records-'));
 const db=init(dir);
 t.after(()=>{
  fs.unlinkSync(path.join(dir,'private','records.json'));
  fs.rmdirSync(path.join(dir,'private'));fs.rmdirSync(dir);
 });
 assert.deepEqual(current(dir),db);
 assert.throws(()=>init(dir),/EEXIST/);
 const id='map';
 const change=(d,action,fields)=>apply(d,{revision:d.revision,operations:[{action,id,...(fields?{fields}:{})}]});
 const added=change(db,'add',{kind:'project',title:'Community pantry map',aliases:['Evening access study'],
  source:{type:'Example notes'},scope:'Volunteer contribution',evidence:['Checked transit schedules'],
  keywords:['transit'],bullet_options:['Check source again']});
 const revised=change(added,'update',{evidence:['Checked opening hours']});
 assert(!revised.projects[0].bullet_options);
 assert.throws(()=>apply(revised,{revision:1,operations:[]}),/Stale/);
 const retired=change(revised,'retire');
 fs.writeFileSync(path.join(dir,'private','records.json'),JSON.stringify(retired));
 assert.throws(()=>checkDraft(sample,dir),/inactive context/);
 assert.throws(()=>guard({profile:'Evening access study'},retired),/inactive context/);
 const restored=change(retired,'restore');
 guard(sample,restored);
 const deleted=change(restored,'delete');
 assert.throws(()=>guard(sample,deleted),/inactive context/);
 assert(!JSON.stringify(deleted).includes('Community pantry map'));
 assert(!JSON.stringify(deleted).includes('opening hours'));
});

test('ATS omits the role and preserves contact destinations with compact labels',()=>{
 const c=copy();
 c.contact.github='github.com/example';
 c.contact.linkedin='@example';
 const result=generate(c,page,'Contacts');
 for(const b of [result.pdf,result.ats]){
  for(const uri of ['https://github.com/example','https://linkedin.com/in/example',
                  'mailto:riley@example.com','tel:+12025550148'])assert(b.includes(uri));
 }
 const other=generate({...c,headline:'Project Planner'},page,'Contacts');
 assert.deepEqual(result.ats,other.ats);
 assert(!result.pdf.equals(other.pdf));
 const unknown=compose({...c,contact:{...c.contact,github:'Portfolio'}},assets,true);
 assert(!Buffer.from(unknown.bytes).includes('https://github.com/example'));
 assert(!Buffer.from(unknown.bytes).equals(result.ats));
});

test('ATS contact rows keep whole fields in order even when space is limited',()=>{
 const {contactRows}=require('../src/engine.cjs');
 const width=row=>row.join(' · ').length;
 const fields=['abc','def','gh','ijkl'];
 assert.deepEqual(contactRows([],width,10),[]);
 assert.deepEqual(contactRows(fields,width,22),[fields]);
 assert.deepEqual(contactRows(fields,width,10),[['abc','def'],['gh','ijkl']]);
 assert.throws(()=>contactRows(fields,width,5),/contact fields/);
});

test('explicit MSc project labels move to the front once in both exports and the editor',()=>{
 const c=copy();
 c.projects.reverse();
 c.projects[1].title='Forecasting | MSc Thesis';
 const expected=copy();
 expected.projects.reverse();
 expected.projects[1].title='MSc thesis | Forecasting';
 const result=generate(c,page,'Thesis');
 assert.equal(c.projects[1].title,'Forecasting | MSc Thesis');
 assert.deepEqual(parseCV(JSON.stringify(c)),expected);
 assert.deepEqual(embedded(result.html,'master'),expected);
 assert.deepEqual(JSON.parse(result.source),expected);
 const normal=generate(expected,page,'Thesis');
 assert(result.pdf.equals(normal.pdf)&&result.ats.equals(normal.ats));
 c.projects[1].title='M.Sc. thesis | Forecasting | MSc thesis';
 assert.deepEqual(parseCV(JSON.stringify(c)),expected);
 for(const other of ['Thesis | Forecasting','MA thesis | Forecasting','Forecasting capstone','MSc thesis archive']){
  c.projects[1].title=other;
  assert.deepEqual(parseCV(JSON.stringify(c)),c);
 }
 c.projects=[];
 assert.deepEqual(parseCV(JSON.stringify(c)),c);
});

test('short ending suggestions reflect measured widths without blocking export',()=>{
 const generated=generate(sample,page,'Sample');
 assert.deepEqual(generated.problems,[]);
 const notes=[];
 for(const ats of [false,true]){
  const r=compose(sample,assets,ats);
  const fields=r.wraps.filter(w=>w.ratio<.5);
  assert.equal(fields.length,r.review.length);
  for(const [i,w] of fields.entries()){
   assert(r.review[i].startsWith(ats?'ATS':'Signature'));
   assert(r.review[i].includes(Math.floor(100*w.ratio)+'%'));
  }
  notes.push(...r.review);
 }
 assert(notes.length);
 assert.deepEqual(generated.review,notes);
});
