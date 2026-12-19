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
