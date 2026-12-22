'use strict';
// Entirely optional. Only "setup" may fetch weights.
const fs=require('node:fs'), path=require('node:path'), os=require('node:os');
const {createHash,randomUUID}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const runtime=path.resolve(process.env.CV_STUDIO_RUNTIME||path.join(os.homedir(),'.cv-studio','e5-v1'));
const revision='761b726dd34fb83930e26aab4e9ac3899aa1fa78';
const hashes={
 'onnx/model_quantized.onnx':'f80102d3f2a1229f387d3c81909990d8945513e347b0eab049f7de3c6f98c193',
 'config.json':'cb99455288675345e1a4f411438d5d0adbba5fbd3a67ea4fb03c015433b996c1',
 'tokenizer_config.json':'a1d6bc8734a6f635dc158508bef000f8e2e5a759c7d92f984b2c86e5ff53425b',
 'tokenizer.json':'0b44a9d7b51c3c62626640cda0e2c2f70fdacdc25bbbd68038369d14ebdf4c39'
};
function verify(file,key) {
 if(createHash('sha256').update(fs.readFileSync(file)).digest('hex')!==hashes[key])throw Error('Invalid model file '+key);
}
function setup(){
 fs.mkdirSync(runtime,{recursive:true});
 const marker=path.join(runtime,'.cv-studio-runtime');
 if(fs.readdirSync(runtime).length&&!fs.existsSync(marker))throw Error('Use an empty dedicated CV_STUDIO_RUNTIME');
 fs.writeFileSync(marker,revision);
 for(const name of ['package.json','package-lock.json'])fs.copyFileSync(path.join(__dirname,'runtime',name),path.join(runtime,name));
 const npm=process.env.npm_execpath||path.join(path.dirname(process.execPath),'node_modules/npm/bin/npm-cli.js');
 const bundled=fs.existsSync(npm);
 execFileSync(bundled?process.execPath:'npm',[...(bundled?[npm]:[]),'ci','--ignore-scripts','--no-fund','--no-audit'],{cwd:runtime,stdio:'inherit',shell:!bundled&&process.platform==='win32'});
 for(const key of Object.keys(hashes)){
  const file=path.join(runtime,'model',key);
  fs.mkdirSync(path.dirname(file),{recursive:true});
  if(fs.existsSync(file)){verify(file,key);continue;}
  const tmp=file+'.'+randomUUID();
  try{
   execFileSync('curl',['-fsSL','--retry','2','--max-time','300','-o',tmp,'https://huggingface.co/Xenova/multilingual-e5-small/resolve/'+revision+'/'+key]);
   verify(tmp,key);fs.renameSync(tmp,file);
  }finally{fs.rmSync(tmp,{force:true});}
 }
}
async function encoder(){
 for(const key of Object.keys(hashes))verify(path.join(runtime,'model',key),key);
 const lib=path.join(runtime,'node_modules','@huggingface','transformers');
 if(require(path.join(lib,'package.json')).version!=='3.8.1')throw Error('Unexpected runtime');
 const {pipeline,env}=require(lib);
 env.allowRemoteModels=false;env.useFSCache=false;env.localModelPath=runtime;
 const pipe=await pipeline('feature-extraction','model',{local_files_only:true,dtype:'q8',device:'cpu',session_options:{intraOpNumThreads:2}});
 return async (texts,prefix)=>{
  const vectors=[];
  for(let i=0;i<texts.length;i+=12){
   const batch=texts.slice(i,i+12).map(t=>prefix+': '+t);
   vectors.push(...(await pipe(batch,{pooling:'mean',normalize:true})).tolist());
  }
  return vectors;
 };
}
function vectors(payload, timeout = 30000){
 const data=execFileSync(process.execPath,[__filename,'worker'],{input:JSON.stringify(payload),timeout,maxBuffer:64*1024*1024,stdio:['pipe','pipe','pipe']});
 return JSON.parse(data);
}
if(require.main===module)(async()=>{
 if(process.argv[2]==='setup'){setup();await encoder();console.log('Local model ready');return;}
 if(process.argv[2]!=='worker')throw Error('Use setup');
 const {queries,passages}=JSON.parse(fs.readFileSync(0,'utf8'));
 const encode=await encoder();
 process.stdout.write(JSON.stringify({queries:await encode(queries,'query'),passages:await encode(passages,'passage')}));
})().catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={vectors,revision};
