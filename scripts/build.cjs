'use strict';
const {normalizeProjects,compose,parseCV,embedded,makeEditor}=require('../src/engine.cjs');
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=f=>fs.readFileSync(f,'utf8');
function loadPage(){
 const template=read(path.join(root,'src','editor.html'));
 const code=read(path.join(root,'src','engine.cjs'));
 return embedded(template.replace('/* ENGINE */',()=>code),'assets',JSON.parse(read(path.join(root,'assets','fonts.json'))));
}
function generate(cv,page,base){
 const assets=embedded(page,'assets');
 cv=normalizeProjects(cv);
 const result=compose(cv,assets),linear=compose(cv,assets,true);
 const html=makeEditor(page,cv,assets,base);
 const recovered=compose(embedded(html,'master'),embedded(html,'assets'));
 const pdf=Buffer.from(result.bytes);
 if(!pdf.equals(Buffer.from(recovered.bytes)))throw Error('The saved editor and the PDF differ.');
 const ats=Buffer.from(linear.bytes);
 if(!ats.equals(Buffer.from(compose(embedded(html,'master'),embedded(html,'assets'),true).bytes)))throw Error('The saved editor and the ATS PDF differ.');
 return {pdf,ats,html,source:JSON.stringify(cv,null,2)+'\n',reports:result.reports,review:[...result.review,...linear.review],problems:[...result.problems,...linear.problems]};
}
function writeFiles(input,dest) {
 const file=path.resolve(input);
 if(!/\.json$/i.test(file)||!/\.pdf$/i.test(dest))throw Error('Use an input .json and a new output .pdf filename.');
 const cv=parseCV(read(file)),target=path.resolve(dest),dir=path.dirname(target),stem=target.slice(0,-4),name=path.basename(stem);
 if(!name||name.includes('<')||name.includes('>'))throw Error('Choose a short application filename.');
 require('./profile.cjs').checkDraft(cv);
 const result=generate(cv,loadPage(),name);
 if(result.problems.length)throw Error(result.problems.join('\n'));
 const same=(a,b)=>process.platform==='win32'?a.toLowerCase()===b.toLowerCase():a===b;
 const files=[[target,result.pdf],[stem+'-ATS.pdf',result.ats],[stem+'.html',result.html]];
 if(!same(file,stem+'.json'))files.push([stem+'.json',result.source]);
 for(const [f] of files)if(fs.existsSync(f))throw Error('File already exists. Choose a new name to preserve '+f);
 fs.mkdirSync(dir,{recursive:true});
 // Exclusive output creation protects previous applications even if two builds race.
 const started=[];
 try{
  for(const [f,data] of files){
   const fd=fs.openSync(f,'wx',0o600);started.push(f);
   try{fs.writeFileSync(fd,data);}finally{fs.closeSync(fd);}
  }
 }catch(err){
  for(const f of started)try{fs.unlinkSync(f);}catch{}
  throw err;
 }
 for(const [f] of files)console.log(f);
 if(files.length===3)console.log('Retained editable input '+file);
 if(result.review.length){
   console.log('Review short endings. Save a line or add a relevant, verified detail.');
   for(const note of result.review)console.log(note);
 }
 for(const a of result.reports) console.log(a.label+' | last baseline '+a.baseline.toFixed(1)+' pt | '+(a.remaining>10?'Room for more evidence.':'balanced'));
}

if(require.main===module){
 try{
   const args=process.argv.slice(2);
   if(args.length===1 && args[0]==='--demo'){
     const sample=parseCV(read(path.join(root,'example.json')));
     if(sample.photo||sample.name!=='Riley Chen'||sample.contact.email!=='riley@example.com')
       throw Error('Restore the fictional demo before regenerating the tracked editor.');
     const demo=generate(sample,loadPage(),'Sample-CV');
     if(demo.problems.length)throw Error(demo.problems.join('\n'));
     fs.writeFileSync(path.join(root,'cv-studio.html'),demo.html);
   }else if(args.length===2)writeFiles(...args);
   else throw Error('Usage: node scripts/build.cjs input.json output/Name.pdf');
 }catch(e){console.error(e.message);process.exitCode=1;}
}
module.exports={compose,embedded,loadPage,generate,writeFiles};
