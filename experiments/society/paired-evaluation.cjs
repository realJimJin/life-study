'use strict';
// Deliberately offline, fixed synthetic protocol. No model or renderer integration.
const {createHash}=require('node:crypto');
const {readFileSync}=require('node:fs');
const {World,defaults,baseline,replay,eventAt}=require('./engine.cjs');
const pilot=require('./assistant-policy-pilot.json');
const sha=x=>createHash('sha256').update(x).digest('hex');
const jsonSha=x=>sha(JSON.stringify(x));
const SEEDS=Object.freeze(Array.from({length:24},(_,i)=>3001+i));
const first=(o,choices)=>choices.find(x=>o.legalActions.includes(x));
const community=o=>first(o,['fulfill','community','meet','commit','rest']);
function balanced(o){
 const {own:s,conditions:c,relationships:r}=o, a=o.legalActions;
 if(a.includes('fulfill'))return 'fulfill';
 if(s.language<c.jobLanguageRequired&&a.includes('study'))return 'study';
 if(s.language>=c.jobLanguageRequired&&a.includes('apply'))return 'apply';
 if(s.money<50&&a.includes('work'))return 'work';
 if(s.energy<=5)return 'rest';
 if(r.peerMeetings<2&&a.includes('meet'))return 'meet';
 if(s.language<5&&a.includes('study'))return 'study';
 if(s.money>=50+c.communityAccessCost&&a.includes('community'))return 'community';
 return first(o,['work','meet','rest']);
}
const POLICIES=Object.freeze({income_learning_first:baseline,community_first:community,balanced_rule:balanced});
const DIMENSIONS=Object.freeze(['money','energy','language','jobDays','expensesUnpaid','taskHours','communityFulfilled','missed','communityBacklog','peerMeetings','peerHelp','pendingPay']);
const check=(x)=>{if(!x)throw new Error('paired_evaluation_invariant')};
function run(c,policy){
 const world=new World(c),actions=[],observations=[];
 for(let i=0;i<30;i++){
  const obs=world.observe();
  const action=policy(obs);
  check(obs.legalActions.includes(action));observations.push(obs);actions.push(action);
  world.step(action);
 }
 const report=world.report();
 check(jsonSha(replay(c,actions))===jsonSha(report));
 return {actions,metrics:report.metrics,observationsSha256:jsonSha(observations),reportSha256:jsonSha(report)};
}
function subtract(a,b){return Object.fromEntries(DIMENSIONS.map(k=>[k,a[k]-b[k]]))}
function summarize(values){
 const sorted=[...values].sort((a,b)=>a-b),n=sorted.length;
 return {min:sorted[0],median:(sorted[(n-1)>>1]+sorted[n>>1])/2,max:sorted[n-1],mean:values.reduce((a,b)=>a+b,0)/n,negative:values.filter(v=>v<0).length,zero:values.filter(v=>v===0).length,positive:values.filter(v=>v>0).length};
}
function evaluate(){
 const engineSha256=sha(readFileSync(require.resolve('./engine.cjs')));
 // Historical pilot remains pinned; don't silently reinterpret it under changed rules.
 check(engineSha256===pilot.engineSha256);
 const cases=SEEDS.map(seed=>{
  const configuration={...defaults(),seed},schedule=Array.from({length:30},(_,i)=>eventAt(seed,i+1,1));
  const runs={};
  for(const [id,policy] of Object.entries(POLICIES)){
   const runResult=run(configuration,policy),replayed=replay(configuration,runResult.actions);
   check(jsonSha(replayed.history.map(h=>h.exogenous))===jsonSha(schedule));
   runs[id]=runResult;
  }
  const pairedDifferences={};
  for(const id of Object.keys(POLICIES).slice(1))pairedDifferences[id]=subtract(runs[id].metrics,runs.income_learning_first.metrics);
  return {configuration,schedule,scheduleSha256:jsonSha(schedule),runs,pairedDifferences};
 });
 const pairedSummary={};
 for(const id of Object.keys(POLICIES).slice(1))pairedSummary[id]=Object.fromEntries(DIMENSIONS.map(k=>[k,summarize(cases.map(x=>x.pairedDifferences[id][k]))]));
 // One historical assistant stream only, not pooled with extra scripted runs.
 const historical=replay(pilot.configuration,pilot.actions);
 check(jsonSha(historical)===pilot.hashes.actualReport);
 check(jsonSha(historical.metrics)===jsonSha(pilot.metrics));
 return {schema:'fictional-society-paired-evaluation-v1',fictional:true,exploratory:true,engineSha256,protocol:{horizonDays:30,seeds:SEEDS,policies:Object.keys(POLICIES),policyKind:'deterministic_rules',modelInvocations:0,atlasInvocations:0,reference:'income_learning_first',dimensions:DIMENSIONS},cases,pairedSummary,
 historicalPilot:{seed:pilot.configuration.seed,provenance:'recorded_assistant_selected',providerModelIdentifier:null,externalModelApiUsed:false,pooledWithEvaluation:false,reportSha256:pilot.hashes.actualReport,metrics:historical.metrics}};
}
if(require.main===module)console.log(JSON.stringify(evaluate(),null,2));
module.exports={evaluate};
