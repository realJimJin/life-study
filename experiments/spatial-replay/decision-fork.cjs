'use strict';
// One fixed synthetic fork of the existing spatial replay. No alternate scene,
// model, provider, or learned policy. Exogenous schedule is checked post-run.
const {createHash}=require('node:crypto');
const {World,baseline,replay}=require('../society/engine.cjs');
const {run,verifyEvidence,verifyLineage,canonical}=require('./replay.cjs');
const SCHEMA='synthetic-decision-fork-v1', DAY=10, MAX_BYTES=512000;
const check=x=>{if(!x)throw new Error('invalid_decision_fork')};
const digest=x=>createHash('sha256').update(canonical(x)).digest('hex');
async function reference(){
 const rendered=await run(true),plain=await run(false);
 for(const parent of [rendered,plain]){
  check(verifyEvidence(JSON.stringify(parent.evidence)));
  check(verifyLineage(parent.evidence,parent.spans));
 }
 const record=rendered.evidence.record,control=plain.evidence.record;
 check(digest(record.report)===digest(control.report)&&canonical(record.actions)===canonical(control.actions));
 check(rendered.spans.length===32&&plain.spans.length===31&&record.checkpoint.day===DAY&&record.checkpoint.actualAtlasOutput===false&&record.checkpoint.actualAtlasCalled===false&&record.checkpoint.chargedCredits===0);
 const turn=record.report.history[DAY-1];
 check(turn.day===DAY&&turn.before.legalActions.includes(turn.action)&&digest(turn.after)===record.checkpointStateDigest);
 return {record,turn,schedule:record.report.history.map(h=>h.exogenous),evidenceDigest:rendered.evidence.digest,unrenderedEvidenceDigest:plain.evidence.digest};
}
function branch(parent,action){
 const {record,turn,schedule}=parent;
 check(typeof action==='string'&&turn.before.legalActions.includes(action));
 const world=new World(record.config),actions=[];
 for(let i=0;i<30;i++){
  const obs=world.observe();
  if(i===DAY-1)check(digest(obs)===digest(turn.before));
  // No future events, previous outcome or spatial representation is supplied
  // to the policy. The intervention is one known legal choice; subsequent
  // steps invoke the same baseline with each branch's public observation.
  const chosen=i<DAY-1?record.actions[i]:i===DAY-1?action:baseline(obs);
  check(obs.legalActions.includes(chosen));
  actions.push(chosen);world.step(chosen);
 }
 const report=world.report(),fork=report.history[DAY-1];
 check(digest(replay(record.config,actions))===digest(report));
 check(canonical(report.history.map(h=>h.exogenous))===canonical(schedule));
 check(canonical(actions.slice(0,DAY-1))===canonical(record.actions.slice(0,DAY-1)));
 check(fork.action===action&&digest(fork.before)===digest(turn.before));
 return {action,actions,beforeDigest:digest(fork.before),afterDigest:digest(fork.after),
  after:fork.after,notes:fork.notes,reportDigest:digest(report),finalMetrics:report.metrics};
}
async function evaluateDecisionFork(){
 const parent=await reference(),{record,turn,schedule}=parent;
 const branches=turn.before.legalActions.map(action=>branch(parent,action));
 const control=branches.find(b=>b.action===turn.action);
 check(control&&control.reportDigest===digest(record.report)&&control.afterDigest===record.checkpointStateDigest&&canonical(control.actions)===canonical(record.actions));
 const result={
  schema:SCHEMA,fictional:true,exploratory:true,day:DAY,horizon:30,
  configuration:record.config,continuation:'scripted_baseline',referenceAction:turn.action,
  prefixActions:record.actions.slice(0,DAY-1),before:turn.before,beforeDigest:digest(turn.before),
  schedule,scheduleDigest:digest(schedule),
  reference:{evidenceDigest:parent.evidenceDigest,unrenderedEvidenceDigest:parent.unrenderedEvidenceDigest,reportDigest:control.reportDigest,
   checkpoint:{source:'procedural_rgbd_input',mockStatus:'success',actualAtlasOutput:false,actualAtlasCalled:false,chargedCredits:0,
    rgbSha256:record.checkpoint.rgbSha256,depthSha256:record.checkpoint.depthSha256,anchorAfterDigest:record.checkpointStateDigest}},
  branches
 };
 // Fresh reference SDK trace IDs are deliberately excluded from the deterministic
 // output. There are no counterfactual traces or images asserted by this module.
 return {record:result,digest:digest(result)};
}
async function evaluateForkAction(action){
 check(typeof action==='string');
 return branch(await reference(),action);
}
async function verifyDecisionFork(serialized){
 try{
  check(typeof serialized==='string'&&Buffer.byteLength(serialized)<=MAX_BYTES);
  const supplied=JSON.parse(serialized);
  // Compare to regenerated semantics, not merely an attacker-recomputed hash.
  const normalized=canonical(supplied);
  return normalized===canonical(await evaluateDecisionFork());
 }catch{return false}
}
if(require.main===module)evaluateDecisionFork().then(x=>process.stdout.write(JSON.stringify(x,null,2)+'\n')).catch(()=>{process.stderr.write('decision_fork_failed\n');process.exitCode=1});
module.exports={evaluateDecisionFork,evaluateForkAction,verifyDecisionFork};
