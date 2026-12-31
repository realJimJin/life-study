'use strict';
// A deterministic sequential receipt never discloses future schedules to the
// caller. The current packet is the sole decision input.
const {createHash}=require('node:crypto');
const {World,defaults,baseline,replay}=require('../society/engine.cjs');
const {canonical}=require('./replay.cjs');
const {packetFor,parseChoice,exact}=require('./public-action.cjs');
const digest=x=>createHash('sha256').update(canonical(x)).digest('hex');
const check=x=>{if(!x)throw Error('invalid_sequential_policy')};
const DAYS=Object.freeze([4,14,23]);
const statuses=Object.freeze(['ok','scripted','not_opted_in','local_only_not_confirmed','busy','budget','timeout','http_error','response_limit','invalid_response','model_mismatch','transport_error','timeout_latched']);
function createSequentialPolicy(){
 const world=new World(defaults()),actions=[],turns=[];let closed=false;
 const packet=()=>{check(!closed&&actions.length<30);return packetFor(world.observe())};
 return Object.freeze({
  packet,
  step(raw){
   const row=exact(raw,['day','observationDigest','action','source','status','attempted','validated']),obs=packet().observation;
   check(row.day===obs.day&&row.observationDigest===digest(obs)&&typeof row.action==='string'&&parseChoice(JSON.stringify({action:row.action}),obs.legalActions)===row.action);
   check(typeof row.attempted==='boolean'&&typeof row.validated==='boolean'&&statuses.includes(row.status));
   const candidate=DAYS.includes(obs.day);
   check(candidate?(row.validated=== (row.status==='ok')&&row.source===(row.validated?'synthetic_http_fixture':'scripted_baseline_fallback')&&row.attempted===!['not_opted_in','local_only_not_confirmed','busy','budget','timeout_latched'].includes(row.status)&&row.status!=='scripted'):(row.status==='scripted'&&row.source==='scripted_baseline'&&!row.attempted&&!row.validated));
   check(row.validated||row.action===baseline(obs));
   actions.push(row.action);world.step(row.action);turns.push({...row});
  },
  finish(){
   check(!closed&&actions.length===30);closed=true;
   const report=world.report(),control=new World(defaults()),controlActions=[];
   for(let day=1;day<=30;day++){const a=baseline(control.observe());controlActions.push(a);control.step(a)}
   const baselineReport=control.report(),schedule=report.history.map(h=>h.exogenous);
   check(digest(replay(defaults(),actions))===digest(report)&&digest(replay(defaults(),controlActions))===digest(baselineReport)&&digest(schedule)===digest(baselineReport.history.map(h=>h.exogenous)));
   for(const row of turns){const h=report.history[row.day-1];check(digest(h.before)===row.observationDigest&&h.action===row.action);row.postActionDigest=digest(h.after)}
   return {turns,actionSequence:actions,reportDigest:digest(report),finalMetrics:report.metrics,baseline:{actionSequence:controlActions,reportDigest:digest(baselineReport),finalMetrics:baselineReport.metrics},scheduleDigest:digest(schedule)};
  }
 });
}
module.exports={createSequentialPolicy,DAYS,statuses,digest};
