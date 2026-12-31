import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { MOVES } from './position-engine.mjs';
import { enumerate, search, METRICS, GOALS, dominates } from './search-lines.mjs';
const fixture = JSON.parse(readFileSync(new URL('./model-evidence.json', import.meta.url), 'utf8'));
const metricKeys = ['totalCoverage','remainingFreeHours','personalHours','missedPromises','smallTasks','personalCoverage','organizationCoverage','uncovered'];
const hash = s => createHash('sha256').update(s).digest('hex');
const digestShape = x => assert.match(x, /^[0-9a-f]{64}$/);
const exact = (o, keys) => { assert.ok(o && Object.getPrototypeOf(o) === Object.prototype); assert.deepEqual(Object.keys(o).sort(), [...keys].sort()); };
const valid = (l,g) => Object.entries(g).every(([k,n]) => { const [d,dir]=GOALS[k];return dir==='min'?l.metrics[d]>=n:l.metrics[d]<=n; });
const cmp = (a,b,priority) => {for(const d of priority){const z=(a.metrics[d]-b.metrics[d])*(METRICS[d]==='max'?-1:1);if(z)return z;}return 0;};
const perm=(id,a,b)=>hash(id+a.lineId).localeCompare(hash(id+b.lineId));
function verifyCase(c){
  exact(c,['id','position','goals','priority','considered','chosen','engine','latencyMs','promptSha','responseSha','modelFeasible','modelOptimal']);
  assert.match(c.id,/^H[1-8]$/);
  const optional=['freeSaturdayHours','protectedHours','translationHours','unavailableWeeks'];
  exact(c.position,['horizon','response','support',...optional.filter(k=>Object.hasOwn(c.position,k))]);
  const oracle=search(c.position,c.goals,c.priority);
  assert.ok(c.priority.every(k=>Object.hasOwn(METRICS,k)));
  assert.ok(Number.isSafeInteger(c.latencyMs)&&c.latencyMs>=0&&c.latencyMs<=120000);
  digestShape(c.promptSha); digestShape(c.responseSha);
  const all=Object.keys(MOVES).flatMap(m=>enumerate(c.position,m));
  assert.equal(c.considered,all.length);
  const feasible=all.filter(l=>valid(l,c.goals)).sort((a,b)=>cmp(a,b,c.priority)||perm(c.id,a,b));
  assert.ok(feasible.length>0); assert.equal(oracle.feasible,feasible.length);
  const best=feasible[0]; assert.ok(oracle.frontier.some(l=>cmp(l,best,c.priority)===0));
  const unique=[...new Map(all.slice().sort((a,b)=>perm(c.id,a,b)).map(l=>[metricKeys.map(k=>l.metrics[k]).join('|'),l])).values()];
  const panel=[];const add=l=>{if(l&&!panel.some(x=>metricKeys.every(k=>x.metrics[k]===l.metrics[k])))panel.push(l);};
  add(best);add(unique.find(l=>!valid(l,c.goals)));add(unique.find(l=>valid(l,c.goals)&&cmp(l,best,c.priority)>0));
  const distance=l=>metricKeys.reduce((s,d)=>s+Math.abs(l.metrics[d]-best.metrics[d]),0);
  for(const l of unique.sort((a,b)=>distance(b)-distance(a)||perm(c.id,a,b)))if(panel.length<6)add(l);
  assert.ok(panel.length>=2&&panel.length<=6);panel.sort((a,b)=>perm(c.id+'order',a,b));
  const candidates=panel.map((l,i)=>({id:'L'+(i+1),lineId:l.lineId,initialMove:l.initialMove,actions:l.steps.map(x=>x.action),metrics:Object.fromEntries(metricKeys.map(k=>[k,l.metrics[k]])),feasible:valid(l,c.goals),optimal:valid(l,c.goals)&&cmp(l,best,c.priority)===0,frontier:valid(l,c.goals)&&!feasible.some(x=>dominates(x,l,c.priority))}));
  for(const recorded of [c.chosen,c.engine]){
    exact(recorded,['id','lineId','initialMove','actions','metrics','feasible','optimal','frontier']); exact(recorded.metrics,metricKeys);
    const derived=candidates.find(l=>l.id===recorded.id); assert.ok(derived,'unknown candidate'); assert.deepEqual(recorded,derived);
  }
  assert.equal(c.engine.lineId,best.lineId); assert.equal(c.engine.optimal,true);
  assert.equal(c.modelFeasible,c.chosen.feasible); assert.equal(c.modelOptimal,c.chosen.optimal);
  const body={scenario:c.position,hardGoals:c.goals,priorityHighestFirst:c.priority.map(k=>({metric:k,direction:METRICS[k]})),candidates:candidates.map(({id,metrics})=>({id,metrics}))};
  const p='<|im_start|>system\nChoose a fictional conditional plan. First satisfy EVERY hard goal (min means at least, max means at most). Then optimize priorities in listed order, using direction max/min. The candidate metrics are exact simulated totals. Return only JSON with key choice, containing one candidate ID. Do not assume real-world outcomes.<|im_end|>\n<|im_start|>user\n'+JSON.stringify(body)+'<|im_end|>\n<|im_start|>assistant\n';
  assert.equal(c.promptSha,hash(p));
}
function verify(data){
  exact(data,['fictional','kind','model','digest','actualInferenceCalls','spans','cases']);
  assert.equal(data.fictional,true);assert.equal(data.kind,'recorded_local_model_benchmark');assert.equal(data.model,'Qwen2.5-1.5B');
  digestShape(data.digest);
  assert.equal(data.cases.length,8);assert.equal(data.actualInferenceCalls,data.cases.length);assert.equal(data.spans,2*data.cases.length);
  assert.deepEqual([...new Set(data.cases.map(c=>c.id))].sort(),['H1','H2','H3','H4','H5','H6','H7','H8']);
  for(const c of data.cases)verifyCase(c);
}
test('redacted recorded cases reproduce eight exact legal panels, goals, metrics, prompt hashes and oracle comparisons',()=>{
  verify(fixture);assert.equal(fixture.cases.filter(c=>c.modelFeasible).length,6);assert.equal(fixture.cases.filter(c=>c.modelOptimal).length,5);
});
test('reject tampered case, fake metric/label, wrong action, wrong oracle, non-finite latency, raw data or digest',()=>{
  const changes=[
    x=>{x.cases[1].id=x.cases[0].id;},
    x=>{x.cases[0].chosen.metrics.totalCoverage++;},
    x=>{x.cases[1].modelFeasible=true;},
    x=>{x.cases[0].chosen.actions[0]='protect_time';},
    x=>{x.cases[1].engine=x.cases[1].chosen;},
    x=>{x.cases[0].goals.minTotalCoverage=2;},
    x=>{x.cases[0].promptSha='a'.repeat(64);},
    x=>{x.cases[0].latencyMs=NaN;},
    x=>{x.cases[0].raw='private output';},
    x=>{x.cases[0].chosen.metrics.raw='private output';},
    x=>{x.digest='not a sha';},
  ];
  for(const change of changes){const x=structuredClone(fixture);change(x);assert.throws(()=>verify(x));}
});
