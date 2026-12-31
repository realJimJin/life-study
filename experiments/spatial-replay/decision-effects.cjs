'use strict';
// Post-run accounting across chronological prefixes of a fixed synthetic run.
// Not a learned policy, causal predictor, or ranking of people.
const {World,defaults,baseline,replay}=require('../society/engine.cjs');
const {run,verifyTrace,SCENARIOS}=require('./policy-runner.cjs');
const {DAYS,digest}=require('./sequential-policy.cjs');
const {canonical}=require('./replay.cjs');
const check=x=>{if(!x)throw Error('invalid_decision_effects')};
const METRICS=Object.freeze(['money','energy','language','jobDays','pendingPay','expensesUnpaid','communityFulfilled','communityBacklog','missed']);
function metricView(report){
 const out=Object.fromEntries(METRICS.map(k=>[k,report.metrics[k]]));
 check(Object.values(out).every(Number.isSafeInteger));return out;
}
function delta(a,b){return Object.fromEntries(METRICS.map(k=>[k,a[k]-b[k]]))}
function immediate(o){
 return {money:o.own.money,energy:o.own.energy,freeHours:o.own.freeHours,pendingPay:o.own.pendingPay,language:o.own.language,communityFulfilled:o.relationships.fulfilled,communityBacklog:o.conditions.communityBacklog};
}
function replayPrefix(actions,lastDay){
 const world=new World(defaults()),chosen=[];
 for(let d=1;d<=30;d++){
  const obs=world.observe(),action=d<=lastDay?actions[d-1]:baseline(obs);
  check(obs.legalActions.includes(action));chosen.push(action);world.step(action);
 }
 const report=world.report();check(digest(replay(defaults(),chosen))===digest(report));
 return {report,chosen};
}
async function explain(scenario='matching'){
 check(SCENARIOS.includes(scenario));
 const {receipt,spans}=await run(scenario);check(verifyTrace(receipt,spans));
 const r=receipt.record,actions=r.actionSequence;
 const prefixes=[0,...DAYS].map(d=>replayPrefix(actions,d));
 const base=prefixes[0].report,full=prefixes.at(-1).report;
 check(digest(base)===r.baseline.reportDigest&&digest(full)===r.reportDigest);
 const schedule=x=>digest(x.history.map(h=>h.exogenous));
 check(prefixes.every(x=>schedule(x.report)===r.scheduleDigest));
 const baseMetrics=metricView(base),fullMetrics=metricView(full),steps=[];
 for(const [i,day] of DAYS.entries()){
  const a=prefixes[i],b=prefixes[i+1],from=a.report.history[day-1],to=b.report.history[day-1],ref=base.history[day-1],decision=r.turns[day-1];
  check(digest(from.before)===digest(to.before)&&digest(to.before)===decision.observationDigest&&to.action===decision.action&&from.action===baseline(to.before));
  check(canonical(a.chosen.slice(0,day-1))===canonical(b.chosen.slice(0,day-1)));
  const previous=metricView(a.report),next=metricView(b.report),effect=delta(next,previous);
  if(to.action===from.action)check(digest(a.report)===digest(b.report));
  steps.push({day,action:to.action,source:decision.source,status:decision.status,baselineActionSameState:from.action,baselineActionOriginalPath:ref.action,originalBaselineActionLegalHere:to.before.legalActions.includes(ref.action),sameStateDigest:digest(to.before),legalActions:to.before.legalActions,
   immediateBefore:immediate(to.before),immediateAfterBaseline:immediate(from.after),immediateAfterSelected:immediate(to.after),previousPrefixFinal:previous,nextPrefixFinal:next,finalDeltaFromThisPrefix:effect,
   previousPrefixReportDigest:digest(a.report),nextPrefixReportDigest:digest(b.report)});
 }
 const total=delta(fullMetrics,baseMetrics);
 for(const k of METRICS)check(steps.reduce((sum,x)=>sum+x.finalDeltaFromThisPrefix[k],0)===total[k]);
 const record={schema:'synthetic-chronological-decision-effects-v1',fictional:true,provenance:'synthetic_fixture_not_model_inference',scenario,actualAISelectedActions:0,providerCalls:0,actualAtlasCalls:0,method:'chronological_prefix_then_scripted_baseline',orderDependent:true,receiptDigest:receipt.digest,scheduleDigest:r.scheduleDigest,baseMetrics,fullMetrics,totalDelta:total,steps,limitations:'Conditional on this synthetic engine, fixture choices, fixed schedule and scripted continuation. Deltas telescope; they are not independent or real-world causal effects.'};
 return {record,digest:digest(record)};
}
async function verifyExplanation(serialized,scenario){
 try{check(typeof serialized==='string'&&Buffer.byteLength(serialized)<=512000);return canonical(JSON.parse(serialized))===canonical(await explain(scenario))}
 catch{return false}
}
if(require.main===module)explain(process.argv[2]??'matching').then(r=>process.stdout.write(JSON.stringify(r,null,2)+'\n')).catch(()=>{process.stderr.write('decision_effects_failed\n');process.exitCode=1});
module.exports={explain,verifyExplanation,METRICS};
