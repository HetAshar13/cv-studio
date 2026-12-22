'use strict';
const fs=require('node:fs'),path=require('node:path');
const {createHash,randomUUID}=require('node:crypto');
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const read=f=>JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,''));
function save(file,obj){
 fs.mkdirSync(path.dirname(file),{recursive:true,mode:0o700});
 const tmp=file+'.'+randomUUID();
 try{
  fs.writeFileSync(tmp,JSON.stringify(obj),{mode:0o600,flag:'wx'});
  fs.renameSync(tmp,file);
 }finally{fs.rmSync(tmp,{force:true});}
}
const ignored=new Set('and to apply develop design implement support good including using for across complex technical a an of and to in the for or with by on di da per e il della la le con i un'.split(' '));
function terms(text){
 return (text.normalize('NFKC').toLowerCase().match(/[\p{L}\d]+(?:\+\+|#)?/gu)||[]).filter(w=>!ignored.has(w));
}
function bm25(texts){
 const df=new Map();
 const docs=texts.map(text=>{
  const tokens=terms(text),tf=new Map();
  for(const token of tokens)tf.set(token,(tf.get(token)||0)+1);
  for(const token of tf.keys())df.set(token,(df.get(token)||0)+1);
  return {tf,n:tokens.length};
 });
 const avg=docs.reduce((s,d)=>s+d.n,0)/docs.length||1;
 return query=>{
  const words=new Set(terms(query));
  return docs.map(({tf,n})=>{
   let score=0;
   for(const t of words){
    const freq=tf.get(t);
    if(!freq)continue;
    const count=df.get(t);
    const idf=Math.log(1+(docs.length-count+.5)/(count+.5));
    score+=idf*(freq*2.2)/(freq+1.2*(.25+.75*n/avg));
   }
   return score;
  });
 };
}
function facts(records){
 const unique=new Map();
 for(const r of records){
  for(const raw of r.evidence){
   const text=raw.trim().replace(/\s+/g,' ');
   if(!text)continue;
   const key=digest(text).slice(0,20),id=r.id+'/'+key;
   unique.set(id,{id,record:r.id,parent:r.parent,title:r.title,text,kind:r.kind,tags:r.keywords||[],scope:r.scope,dates:r.dates,contribution:r.contribution,
    ref:r.source.fact_refs?.[key]||r.source.type});
  }
 }
 return [...unique.values()].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
}
function rankIds(items,scores){
 return scores.map((s,i)=>({s,i})).filter(x=>x.s>0).sort((a,b)=>b.s-a.s||a.i-b.i).map(x=>x.i);
}
function fuse(length,lists){
 const scores=Array(length).fill(0);
 for(const list of lists)list.forEach((id,pos)=>{scores[id]+=1/(61+pos);});
 return scores;
}
const valid=(xs,n)=>Array.isArray(xs)&&xs.length===n&&xs.every(x=>Array.isArray(x)&&x.length===384&&x.every(Number.isFinite));
function search(items,queries,method='keyword',cacheFile,embed){
 if(!['semantic','hybrid','keyword'].includes(method))throw Error('Unknown search method');
 if(!items.length)return queries.map(()=>[]);
 const docs=items.map(x=>x.title+' — '+x.text+' '+(x.tags||[]).join(' '));
 const lexical=bm25(docs);
 let vectors;
 if(method!=='keyword'){
  const model=require('./semantic.cjs');
  const key=digest([model.revision,'q8-v1',items.map(x=>x.id),docs]);
  let cached;
  if(cacheFile&&fs.existsSync(cacheFile)){
   const c=read(cacheFile);
   if(c.key===key&&valid(c.values,items.length)&&digest(c.values)===c.check)cached=c.values;
   else fs.rmSync(cacheFile);
  }
  vectors=(embed||model.vectors)({queries,passages:cached?[]:docs});
  if(cached)vectors.passages=cached;
  if(!valid(vectors.queries,queries.length)||!valid(vectors.passages,items.length))throw Error('Bad vectors');
  if(!cached&&cacheFile)save(cacheFile,{key,values:vectors.passages,check:digest(vectors.passages)});
 }
 return queries.map((query,q)=>{
  if(!terms(query).length)return [];
  const k=rankIds(items,lexical(query));
  const s=vectors?rankIds(items,vectors.passages.map(v=>v.reduce((sum,n,i)=>sum+n*vectors.queries[q][i],0))):[];
  const result=method==='keyword'?k:method==='semantic'?s:rankIds(items,fuse(items.length,[k,s]));
  const seen=new Set(),out=[];
  for(const i of result){
   if(seen.has(items[i].text))continue;
   seen.add(items[i].text);
   out.push({id:items[i].id,keyword:k.indexOf(i)+1||null,semantic:s.indexOf(i)+1||null});
  }
  return out;
 });
}
module.exports={facts,search,bm25,terms,digest,read,save,fuse};
