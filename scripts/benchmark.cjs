'use strict';
const {search}=require('./search.cjs');
const samples=[
 ['stream','Deduplicated late warehouse deliveries with SQL window functions.'],
 ['stream','Benchmarked a synthetic batch of orders and recorded median run time.'],
 ['energy','Compared heater controls and electricity demand under different weather conditions.'],
 ['energy','Calibrated a temperature sensor against a reference instrument.'],
 ['ai','Evaluated generated answers against a labelled set of questions.'],
 ['ai','Built a Python parser to reject invalid JSON before tool calls.'],
 ['bi','Presented regional revenue in a dashboard with drill-down filters.'],
 ['bi','Reconciled invoices against bank deposits to identify missing payments.'],
 ['systems','Implemented a C++ queue to limit memory consumption.'],
 ['systems','Wrote C# integration tests for a returns API.']
];
const queries=['SQL window functions','batch run time','ridurre il consumo di energia','calibrazione dei sensori','valutazione delle risposte generate','tool call validation JSON','analisi delle vendite per regione','invoice reconciliation','C++ memory management','C# returns API'];
function benchmark(items,jobs,methods){
 const results=[];
 for(const method of methods){
  const start=performance.now();
  const matches=search(items,jobs.map(x=>x.query),method);
  const ranks=matches.map((list,i)=>list.findIndex(x=>jobs[i].ids.includes(x.id))+1);
  results.push({method,count:ranks.length,first:ranks.filter(n=>n===1).length,
   top3:ranks.filter(n=>n&&n<=3).length,mrr:+(ranks.reduce((a,n)=>a+(n?1/n:0),0)/ranks.length).toFixed(3),
   ms:Math.round(performance.now()-start),ranks});
 }
 return results;
}
if(require.main===module){
 const items=samples.map(([title,text],i)=>({id:String(i),text,title}));
 const jobs=queries.map((query,i)=>({query,ids:[String(i)]}));
 console.log(JSON.stringify(benchmark(items,jobs,process.argv.includes('--model')?['keyword','semantic','hybrid']:['keyword']),null,2));
}
module.exports={benchmark};
