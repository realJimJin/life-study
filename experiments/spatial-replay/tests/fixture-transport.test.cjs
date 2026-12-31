'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
let networkAttempts=0;
const deny=()=>{networkAttempts++;throw Error('network forbidden')};
globalThis.fetch=deny;
for(const [mod,names] of [['node:http',['request','get']],['node:https',['request','get']],['node:http2',['connect']],['node:net',['connect','createConnection']],['node:tls',['connect']],['node:dns',['lookup','resolve']],['node:dgram',['createSocket']]]){
 const m=require(mod);for(const n of names)m[n]=deny;
}
require('node:net').Socket.prototype.connect=deny;
const {MODELS,FIXTURE_DIGEST,makeSyntheticHttpFixture,createFixtureAdapter,fixtureAttempt,reply,goodTags,chatReply}=require('../fixture-transport.cjs');
const {World,defaults,baseline}=require('../../society/engine.cjs');
const model=MODELS[0],config={model,expectedDigest:FIXTURE_DIGEST,timeoutMs:20,attemptBudget:3};
const consent={allowLocalModel:true,cloudDisabledConfirmed:true};
const obs=new World(defaults()).observe();
const fixture=(plans,c=config)=>{const f=makeSyntheticHttpFixture(plans);return {f,a:createFixtureAdapter(c,f)}};
const good=()=>fixtureAttempt(model,'rest');
test('explicit opt-in, fixed loopback/tag/chat/tag routes, matched digest, one-key legal fixture response',async()=>{
 const {f,a}=fixture([good(),good(),good()]);
 const disabled=await a.choose(obs,{...consent,allowLocalModel:false});
 const noConfirmation=await a.choose(obs,{...consent,cloudDisabledConfirmed:false});
 assert.equal(disabled.status,'not_opted_in');assert.equal(noConfirmation.status,'local_only_not_confirmed');
 assert.equal(f.stats().httpRequests,0);assert.equal(a.stats().attemptedDecisions,0);
 for(let i=0;i<3;i++){
  const r=await a.choose(obs,consent);
  assert.equal(r.status,'ok');assert.equal(r.action,'rest');assert.equal(r.fixtureResponseValidated,true);
  assert.equal(r.actualModelUsed,false);assert.equal(r.fixtureIdentityAuthenticated,false);assert.equal(r.providerApiCalls,0);
  assert.equal(r.preflightPassed,true);assert.equal(r.postflightPassed,true);
  assert.doesNotMatch(JSON.stringify(r),/PRIVATE_CANARY|prompt|content|thinking|tool_calls/);
 }
 assert.equal((await a.choose(obs,consent)).status,'budget');
 assert.equal(a.stats().attemptedDecisions,3);assert.equal(a.stats().chatAttempts,3);assert.equal(f.stats().httpRequests,9);
 assert.equal(f.stats().maxActive,1);
 for(let i=0;i<9;i++){
  const c=f.stats().calls[i];assert.equal(c.hostname,'127.0.0.1');assert.equal(c.port,11434);assert.equal(c.redirect,'error');
  assert.equal(c.path,i%3===1?'/api/chat':'/api/tags');assert.equal(c.method,i%3===1?'POST':'GET');
  if(i%3===1){assert.equal(c.think,false);assert.equal(c.tools,false);assert.deepEqual(c.legalEnum,obs.legalActions);assert(c.requestBytes<=8192)}
 }
 assert.doesNotMatch(JSON.stringify(f.stats()),/Fictional society|PRIVATE_CANARY|content|prompt/);
 assert.equal(networkAttempts,0);
});
test('zero cap, disallowed model/endpoint/transport and malicious public data fail before HTTP',async()=>{
 const {f,a}=fixture([good()],{...config,attemptBudget:0});
 assert.equal((await a.choose(obs,consent)).status,'budget');assert.equal(f.stats().httpRequests,0);
 for(const c of [{...config,model:'remote:model'},{...config,expectedDigest:'0'.repeat(64)},{...config,hostname:'example.com'},{...config,attemptBudget:4}]){
  assert.throws(()=>createFixtureAdapter(c,makeSyntheticHttpFixture([good()])),/invalid_(?:local_fixture|public_action)_contract/);
 }
 assert.throws(()=>createFixtureAdapter(config,{request:()=>Promise.resolve('bad')}),/invalid_(?:local_fixture|public_action)_contract/);
 let invoked=0;
 await assert.rejects(a.choose({...obs,get own(){invoked++;return obs.own}},consent));assert.equal(invoked,0);
 await assert.rejects(a.choose({...obs,seed:1},consent));assert.equal(f.stats().httpRequests,0);
 assert.equal(networkAttempts,0);
});
test('digest rechecked before/after each chat; wrong, duplicate or remote identity fails closed',async()=>{
 const wrong=JSON.stringify({models:[{name:model,model,digest:'b'.repeat(64),size:1}]});
 const row={name:model,model,digest:FIXTURE_DIGEST,size:1};
 for(const body of [wrong,JSON.stringify({models:[row,row]}),JSON.stringify({models:[{...row,remote_host:'PRIVATE_CANARY'}]}),'{"models":[],"models":[]}']){
  const {f,a}=fixture([{...good(),preflight:reply(body)}]);const r=await a.choose(obs,consent);
  assert(['model_mismatch','invalid_response'].includes(r.status));assert.equal(r.action,baseline(obs));assert.equal(a.stats().chatAttempts,0);assert.equal(f.stats().httpRequests,1);
 }
 const {f,a}=fixture([{...good(),postflight:reply(wrong)},good()]);
 const bad=await a.choose(obs,consent);assert.equal(bad.status,'model_mismatch');assert.equal(bad.preflightPassed,true);assert.equal(bad.postflightPassed,false);assert.equal(bad.action,baseline(obs));
 const ok=await a.choose(obs,consent);assert.equal(ok.status,'ok');assert.equal(f.stats().httpRequests,6);assert.equal(a.stats().attemptedDecisions,2);
 assert.equal(networkAttempts,0);
});
test('redirects, oversized envelope/action, tool/thinking and wrong response model are rejected without retries',async()=>{
 const result=JSON.parse(chatReply(model,'rest'));
 const mutants=[
  {...result,model:MODELS[1]},
  {...result,done:false},
  {...result,done_reason:'length'},
  {...result,message:{...result.message,content:'{"action":"work"}'}},
  {...result,message:{...result.message,content:'{"action":"rest","rationale":"PRIVATE_CANARY"}'}},
  {...result,message:{...result.message,thinking:'PRIVATE_CANARY'}},
  {...result,message:{...result.message,tool_calls:[]}},
  {...result,message:{...result.message,content:'x'.repeat(129)}},
 ];
 for(const x of mutants){
  const {f,a}=fixture([{...good(),chat:reply(JSON.stringify(x))}]);const r=await a.choose(obs,consent);
  assert.equal(r.status,'invalid_response');assert.equal(r.action,baseline(obs));assert.equal(a.stats().chatAttempts,1);assert.equal(f.stats().httpRequests,2);
  assert.doesNotMatch(JSON.stringify(r),/PRIVATE_CANARY|prompt|thinking|tool_calls/);
 }
 const oversized=fixture([{...good(),chat:reply('x'.repeat(262145))}]);
 assert.equal((await oversized.a.choose(obs,consent)).status,'response_limit');assert.equal(oversized.f.stats().httpRequests,2);
 const redirect=fixture([{...good(),chat:{kind:'reply',statusCode:302,body:'PRIVATE_CANARY'}}]);
 assert.equal((await redirect.a.choose(obs,consent)).status,'http_error');assert.equal(redirect.f.stats().httpRequests,2);
 assert.equal(networkAttempts,0);
});
test('late uncooperative preflight keeps hard busy gate until actual settle, then recheck new attempt',async()=>{
 const late={...good(),preflight:{...good().preflight,kind:'late'}};
 const {f,a}=fixture([late,good()],{...config,timeoutMs:5,attemptBudget:2});
 const first=a.choose(obs,consent);
 assert.equal((await a.choose(obs,consent)).status,'busy');
 const timed=await first;assert.equal(timed.status,'timeout');assert.equal(timed.action,baseline(obs));
 assert.equal(a.stats().busy,true);assert.equal(f.stats().active,1);
 const blocked=await a.choose(obs,consent);assert.equal(blocked.status,'busy');assert.equal(a.stats().attemptedDecisions,1);
 await new Promise(resolve=>setTimeout(resolve,45));
 assert.equal(a.stats().busy,false);assert.equal(f.stats().lateSettles,1);assert.equal(f.stats().httpRequests,1);assert.equal(a.stats().chatAttempts,0);
 assert.equal(timed.status,'timeout');
 assert.equal((await a.choose(obs,consent)).status,'ok');assert.equal(f.stats().maxActive,1);assert.equal(f.stats().httpRequests,4);
 assert.equal(networkAttempts,0);
});
test('late chat and postflight cannot accept choice; hung transport stays busy; cooperative abort clears only once settled',async()=>{
 for(const phase of ['chat','postflight']){
  const late={...good(),[phase]:{...good()[phase],kind:'late'}};
  const {f,a}=fixture([late,good()],{...config,timeoutMs:5,attemptBudget:2});
  const first=await a.choose(obs,consent);assert.equal(first.status,'timeout');assert.equal(first.action,baseline(obs));
  assert.equal(first.fixtureResponseValidated,false);assert.equal(a.stats().busy,true);assert.equal((await a.choose(obs,consent)).status,'busy');
  await new Promise(resolve=>setTimeout(resolve,45));
  assert.equal(a.stats().busy,false);assert.equal(f.stats().lateSettles,1);assert.equal(f.stats().httpRequests,phase==='chat'?2:3);
  assert.equal(first.status,'timeout');assert.equal((await a.choose(obs,consent)).status,'ok');assert.equal(f.stats().maxActive,1);
 }
 const hung=fixture([{...good(),chat:{...good().chat,kind:'hang'}},good()],{...config,timeoutMs:5});
 assert.equal((await hung.a.choose(obs,consent)).status,'timeout');
 assert.equal((await hung.a.choose(obs,consent)).status,'busy');assert.equal(hung.f.stats().active,1);assert.equal(hung.a.stats().attemptedDecisions,1);
 const aborted=fixture([{...good(),chat:{...good().chat,kind:'abort'}},good()],{...config,timeoutMs:5});
 assert.equal((await aborted.a.choose(obs,consent)).status,'timeout');
 await new Promise(resolve=>setTimeout(resolve,0));
 assert.equal(aborted.f.stats().aborts,1);assert.equal(aborted.a.stats().busy,false);
 assert.equal((await aborted.a.choose(obs,consent)).status,'ok');assert.equal(aborted.f.stats().maxActive,1);
 assert.equal(networkAttempts,0);
});
test('throw and rejection are bounded fallback errors, not provider raw message',async()=>{
 for(const kind of ['throw','reject']){
  const {f,a}=fixture([{...good(),chat:{...good().chat,kind}}]);const r=await a.choose(obs,consent);
  assert.equal(r.status,'transport_error');assert.equal(r.action,baseline(obs));assert.equal(f.stats().httpRequests,2);assert.doesNotMatch(JSON.stringify(r),/PRIVATE_CANARY/);
 }
 assert.equal(networkAttempts,0);
});
