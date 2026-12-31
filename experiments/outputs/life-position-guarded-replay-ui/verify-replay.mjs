import fs from 'node:fs';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import {guard} from '../life-position-guarded-policy/guard.mjs';
import {enumerate,search,METRICS,GOALS} from '../../life-position-engine/search-lines.mjs';
import {MOVES} from '../../life-position-engine/position-engine.mjs';
const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
const read=p=>fs.readFileSync(new URL(p,import.meta.url),'utf8');
const exact=(x,keys)=>{assert.ok(x&&Object.getPrototypeOf(x)===Object.prototype);assert.deepEqual(Object.keys(x).sort(),[...keys].sort());};
const digest=x=>assert.match(x,/^[0-9a-f]{64}$/);
const metrics=['totalCoverage','remainingFreeHours','personalHours','missedPromises','smallTasks','personalCoverage','organizationCoverage','uncovered'];
const valid=(l,g)=>Object.entries(g).every(([k,n])=>{const[d,dir]=GOALS[k];return dir==='min'?l.metrics[d]>=n:l.metrics[d]<=n;});
const cmp=(a,b,pr)=>{for(const d of pr){const z=(a.metrics[d]-b.metrics[d])*(METRICS[d]==='max'?-1:1);if(z)return z;}return 0;};
const perm=(id,a,b)=>sha(id+a.lineId).localeCompare(sha(id+b.lineId));
const line=l=>({lineId:l.lineId,initialMove:l.initialMove,actions:l.steps.map(s=>s.action),metrics:Object.fromEntries(metrics.map(k=>[k,l.metrics[k]]))});
const changes=['Explicit reply changed to push_back','Availability changed: weeks 0 and 8 unavailable','Explicit reply changed to accept','Availability changed: week 0 unavailable'];
const embedded=h=>{const m=[...h.matchAll(/<script id="data" type="application\/json">([\s\S]*?)<\/script>/g)];assert.equal(m.length,1);return JSON.parse(m[0][1]);};
function verify(data,html){
  exact(data,['record','recordSha256']);digest(data.recordSha256);const r=data.record;
  assert.equal(sha(JSON.stringify(r)),data.recordSha256);assert.deepEqual(embedded(html),data);
  exact(r,['schema','fictional','mode','model','provenance','counts','cases']);assert.equal(r.schema,'life-position-guarded-recorded-replay-v1');assert.equal(r.fictional,true);assert.equal(r.mode,'recorded_local_inference_replay_not_live');assert.equal(r.model,'Qwen2.5-1.5B-Instruct Q4_K_M');
  exact(r.provenance,['privateEvidenceSha256','privateRecordDigest','protocolSha256','manifestSha256','runnerSha256','guardSha256','engineSha256','searchSha256','weightsSha256','binarySha256','correctedReplayGuardSha256']);assert.equal(r.provenance.guardSha256,'da79db6239d9f0876e5a6f3813ffe753c6f38edbb1441fc993a21dd477a49583');for(const d of Object.values(r.provenance))digest(d);
  for(const [url,key]of [['../../life-position-engine/position-engine.mjs','engineSha256'],['../../life-position-engine/search-lines.mjs','searchSha256'],['../life-position-guarded-policy/guard.mjs','correctedReplayGuardSha256']])assert.equal(sha(read(url)),r.provenance[key]);
  assert.equal(r.cases.length,8);const done=[];
  const counts={cases:0,modelSuggestions:0,rawFeasible:0,rawOptimal:0,modelRetained:0,deterministicFallback:0,finalFeasible:0,finalOptimal:0,replans:0,priorIllegal:0,enumeratedLines:0,sdkSpans:0,inferenceSpans:0};
  for(const [i,c] of r.cases.entries()){
    exact(c,['id','replans','changedAssumption','position','goals','priority','considered','feasibleCount','candidates','suggestion','proposedPlan','priorPlan','spanCounts']);
    const pair=Math.floor(i/2)+1,after=Boolean(i%2);assert.equal(c.id,'P'+pair+(after?'-after':'-before'));assert.equal(c.replans,after?'P'+pair+'-before':null);assert.equal(c.changedAssumption,after?changes[pair-1]:null);
    exact(c.position,['horizon','response','support','freeSaturdayHours','protectedHours','translationHours','unavailableWeeks']);
    const oracle=search(c.position,c.goals,c.priority),all=Object.keys(MOVES).flatMap(k=>enumerate(c.position,k));
    const eligible=all.filter(l=>valid(l,c.goals)).sort((a,b)=>cmp(a,b,c.priority)||perm(c.id,a,b));assert.ok(eligible.length);assert.equal(c.considered,all.length);assert.equal(c.feasibleCount,eligible.length);assert.equal(oracle.feasible,eligible.length);const best=eligible[0];
    const unique=[...new Map(all.slice().sort((a,b)=>perm(c.id,a,b)).map(l=>[metrics.map(k=>l.metrics[k]).join('|'),l])).values()];const panel=[],add=l=>{if(l&&!panel.some(x=>metrics.every(k=>x.metrics[k]===l.metrics[k])))panel.push(l);};
    add(best);add(unique.find(l=>!valid(l,c.goals)));add(unique.find(l=>valid(l,c.goals)&&cmp(l,best,c.priority)>0));const distance=l=>metrics.reduce((s,d)=>s+Math.abs(l.metrics[d]-best.metrics[d]),0);for(const l of unique.sort((a,b)=>distance(b)-distance(a)||perm(c.id,a,b)))if(panel.length<6)add(l);assert.ok(panel.length>=2);panel.sort((a,b)=>perm(c.id+'order',a,b));
    const candidates=panel.map((l,k)=>({id:'L'+(k+1),...line(l)}));assert.deepEqual(c.candidates,candidates);
    exact(c.suggestion,['choice','status','line','feasible','optimal','promptSha256','responseSha256']);assert.equal(c.suggestion.status,'validated');digest(c.suggestion.responseSha256);digest(c.suggestion.promptSha256);
    const originalPosition={...c.position};if(!originalPosition.unavailableWeeks.length)delete originalPosition.unavailableWeeks;
    const body={scenario:originalPosition,hardGoals:c.goals,priorityHighestFirst:c.priority.map(k=>({metric:k,direction:METRICS[k]})),candidates:candidates.map(({id,metrics})=>({id,metrics}))};
    const p='<|im_start|>system\nChoose a fictional conditional plan. First satisfy EVERY hard goal (min means at least, max means at most). Then optimize priorities in listed order, using direction max/min. The candidate metrics are exact simulated totals. Return only JSON with key choice, containing one candidate ID. Do not assume real-world outcomes.<|im_end|>\n<|im_start|>user\n'+JSON.stringify(body)+'<|im_end|>\n<|im_start|>assistant\n';assert.equal(sha(p),c.suggestion.promptSha256);
    const selection=candidates.find(l=>l.id===c.suggestion.choice);assert.ok(selection);const chosen=all.find(l=>l.lineId===selection.lineId);assert.deepEqual(c.suggestion.line,line(chosen));const feasible=valid(chosen,c.goals),optimal=feasible&&cmp(chosen,best,c.priority)===0;assert.equal(c.suggestion.feasible,feasible);assert.equal(c.suggestion.optimal,optimal);
    const prior=after?done[i-1]:null;if(prior){assert.deepEqual(c.goals,prior.case.goals);assert.deepEqual(c.priority,prior.case.priority);const field=pair===1||pair===3?'response':'unavailableWeeks';assert.notDeepEqual(c.position[field],prior.case.position[field]);const without=(o,k)=>Object.fromEntries(Object.entries(o).filter(([x])=>x!==k));assert.deepEqual(without(c.position,field),without(prior.case.position,field));}
    const g=guard({...c,change:c.changedAssumption},{choice:c.suggestion.choice,status:c.suggestion.status},prior);exact(c.proposedPlan,['source','reason','line','feasible','optimal']);assert.equal(c.proposedPlan.source,g.source);assert.equal(c.proposedPlan.reason,g.reason);assert.equal(c.proposedPlan.feasible,g.feasible);assert.equal(c.proposedPlan.optimal,g.optimal);assert.equal(g.considered,c.considered);assert.equal(g.feasibleCount,c.feasibleCount);assert.deepEqual(c.proposedPlan.line,line(all.find(l=>l.lineId===g.lineId)));
    assert.deepEqual(c.priorPlan,g.replan?{previousCase:g.replan.priorCase,previousLineId:g.replan.priorLineId,previousProposalInvalidated:g.replan.previousProposalInvalidated,priorLineStillLegal:g.replan.priorLineStillLegal,priorLineStillFeasible:g.replan.priorLineStillFeasible}:null);
    assert.deepEqual(c.spanCounts,{case:1,inference:1});
    counts.cases++;counts.modelSuggestions++;counts.rawFeasible+=Number(feasible);counts.rawOptimal+=Number(optimal);counts.modelRetained+=Number(g.source==='actual_model');counts.deterministicFallback+=Number(g.source==='deterministic_fallback');counts.finalFeasible+=Number(g.feasible);counts.finalOptimal+=Number(g.optimal);counts.replans+=Number(!!g.replan);counts.priorIllegal+=Number(!!g.replan&&!g.replan.priorLineStillLegal);counts.enumeratedLines+=g.considered;counts.sdkSpans+=c.spanCounts.case+c.spanCounts.inference;counts.inferenceSpans+=c.spanCounts.inference;
    done.push({id:c.id,guarded:g,case:c});
  }
  assert.deepEqual(r.counts,counts);return counts;
}
const fixture=JSON.parse(read('./replay.json')),html=read('./index.html');const counts=verify(fixture,html);
const attacks=Object.keys(counts).map(k=>x=>{x.record.counts[k]++;});attacks.push(x=>{x.record.cases[0].suggestion.feasible=false;},x=>{x.record.cases[0].suggestion.optimal=false;},x=>{x.record.cases[0].suggestion.raw='private';},x=>{x.record.cases[0].spanCounts.inference=2;},x=>{x.record.cases[0].candidates[0].metrics.uncovered++;},x=>{x.record.cases[1].priorPlan.priorLineStillLegal=!x.record.cases[1].priorPlan.priorLineStillLegal;},x=>{x.record.cases[1].changedAssumption='changed something else';},x=>{x.record.cases[0].proposedPlan.source='deterministic_fallback';},x=>{x.record.cases[1].id=x.record.cases[0].id;},x=>{x.record.cases[0].suggestion.promptSha256='a'.repeat(64);});
for(const change of attacks){const x=structuredClone(fixture);change(x);x.recordSha256=sha(JSON.stringify(x.record));const h=html.replace(/(<script id="data" type="application\/json">)[\s\S]*?(<\/script>)/,(_,a,b)=>a+JSON.stringify(x)+b);assert.throws(()=>verify(x,h));}
assert.throws(()=>verify(fixture,html.replace(fixture.recordSha256,'0'.repeat(64))));
console.log('Verified '+counts.cases+' fictional recorded decisions, exact deterministic replay and '+counts.replans+' replans; '+(attacks.length+1)+' tamper checks. No model invocation. Recorded source/response hashes and span counts are historical provenance, not independently authenticated by this redacted fixture.');
