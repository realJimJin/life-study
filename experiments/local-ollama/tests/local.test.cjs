'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const {createLocalAdapter,createFixtureAdapter}=require('../ollama.cjs');const {SCHEMA,observeStart,transitionFromStart}=require('../world.cjs');const {compare}=require('../compare.cjs');
const start={scenario:SCHEMA,freeDays:1,requestCount:4,hoursPerRequest:2,institution:'rotation'};
const config={model:'llama3.2:3b',expectedDigest:'a'.repeat(64),timeoutMs:100};
const consent={allowLocalModel:true,cloudDisabledConfirmed:true};
const installed=()=>JSON.stringify({models:[{name:config.model,model:config.model,digest:config.expectedDigest,size:123456}]});
const output=(choice={actionCode:'accept_all',rationaleCode:'coverage_priority'})=>JSON.stringify({model:config.model,done:true,done_reason:'stop',message:{role:'assistant',content:JSON.stringify(choice)}});
function fixture(handler=()=>output()){const calls=[];const adapter=createFixtureAdapter(config,async(path,method,body,signal)=>{calls.push({path,method,body,signal});return path==='/api/tags'?installed():handler()});return {adapter,calls}}
test('explicit local-only consent; production factory construction makes no network',async()=>{
 const {adapter,calls}=fixture();assert.equal((await adapter.choose(start,{...consent,allowLocalModel:false})).status,'not_opted_in');
 assert.equal((await adapter.choose(start,{...consent,cloudDisabledConfirmed:false})).status,'local_only_not_confirmed');assert.equal(calls.length,0);
 assert.equal((await createLocalAdapter(config).choose(start,{...consent,allowLocalModel:false})).status,'not_opted_in');
});
test('fixed routes, scoped fictional observation, latent hidden, fixture cannot claim model use',async()=>{
 const {adapter,calls}=fixture();const a=await compare(adapter,start,{reaction:'resistant'},consent),b=await compare(adapter,start,{reaction:'supportive'},consent);
 assert.deepEqual(calls.map(c=>[c.path,c.method]),[['/api/tags','GET'],['/api/chat','POST'],['/api/tags','GET'],['/api/chat','POST']]);
 assert.equal(calls[1].body,calls[3].body);
 const body=JSON.parse(calls[1].body);assert.deepEqual(JSON.parse(body.messages[1].content),start);assert.equal(body.stream,false);assert.equal(body.think,false);assert(body.options.num_predict<=96);
 assert.equal(a.adapter.status,'ok');assert.equal(a.adapter.provenance.modelUsed,false);assert.equal(a.adapter.provenance.providerCode,'transport_fixture');
 assert.equal(a.deterministic.outcome.timePromised,2);assert.equal(a.adapter.outcome.timePromised,8);assert.notEqual(a.adapter.outcome.reply,b.adapter.outcome.reply);
 assert.throws(()=>observeStart({...start,reaction:'resistant'}),/invalid_input/);
});
test('reject arbitrary model identifiers/digests, require exact installed pinned manifest; never call chat on mismatch',async()=>{
 assert.throws(()=>createLocalAdapter({...config,model:'gemma4:cloud'}),/invalid_config/);
 assert.throws(()=>createLocalAdapter({...config,expectedDigest:'0'.repeat(64)}),/invalid_config/);
 for(const models of [[],[{name:config.model,model:config.model,digest:'b'.repeat(64),size:12}],[{name:config.model,model:config.model,digest:config.expectedDigest,size:12,remote_model:'secret'}]]){
  const paths=[];const a=createFixtureAdapter(config,async path=>{paths.push(path);return JSON.stringify({models})});
  assert.equal((await a.choose(start,consent)).status,'model_not_installed_or_mismatch');assert.deepEqual(paths,['/api/tags']);
 }
});
test('reject response extra fields, factual contradiction, oversized payload, wrong model, incomplete, tool calls; never retain raw text',async()=>{
 const secret='PRIVATE_CANARY';
 const variants=[output({...JSON.parse(JSON.parse(output()).message.content),reasoning:secret}),output({actionCode:'accept_all',rationaleCode:'no_availability'}),'x'.repeat(262145),JSON.stringify({...JSON.parse(output()),model:secret}),JSON.stringify({...JSON.parse(output()),done:false}),JSON.stringify({...JSON.parse(output()),message:{...JSON.parse(output()).message,tool_calls:[{name:secret}]}})];
 for(const x of variants){const {adapter}=fixture(()=>x);const got=await adapter.choose(start,consent);assert.equal(got.status,'invalid_response');assert(!JSON.stringify(got).includes(secret));assert(!Object.hasOwn(got,'choice'))}
});
test('timeout aborts, returns fixed safe provenance, blocks overlapping calls',async()=>{
 let resolveResponse,signal;const a=createFixtureAdapter({...config,timeoutMs:10},(path,method,body,s)=>{signal=s;return path==='/api/tags'?Promise.resolve(installed()):new Promise(r=>resolveResponse=r)});
 const r=await a.choose(start,consent);assert.equal(r.status,'timeout');assert(signal.aborted);assert.equal((await a.choose(start,consent)).status,'busy');resolveResponse(output());await new Promise(r=>setImmediate(r));assert.equal(r.status,'timeout');
});
test('offline network canary, fixture errors fixed, no sensitive fields',async()=>{
 const http=require('node:http'),https=require('node:https'),net=require('node:net');const orig=[http.request,https.request,global.fetch,net.connect];let attempts=0;
 const deny=()=>{attempts++;throw new Error('NETWORK_FORBIDDEN')};
 try{http.request=https.request=global.fetch=net.connect=deny;const {adapter}=fixture();assert.equal((await adapter.choose(start,consent)).status,'ok');const f=createFixtureAdapter(config,()=>{throw new Error('PRIVATE_CANARY')});const r=await f.choose(start,consent);assert.equal(r.status,'transport_error');assert(!JSON.stringify(r).includes('PRIVATE_CANARY'));assert.equal(attempts,0)}finally{[http.request,https.request,global.fetch,net.connect]=orig}
});
test('all 5400 independent world transitions preserve coverage counts',()=>{
 let n=0;for(let freeDays=0;freeDays<=5;freeDays++)for(let requestCount=1;requestCount<=5;requestCount++)for(let hoursPerRequest=1;hoursPerRequest<=10;hoursPerRequest++)for(const institution of ['none','rotation','paid'])for(const reaction of ['supportive','resistant'])for(const action of ['accept_all','offer_one','decline_recurring']){
  const r=transitionFromStart({...start,freeDays,requestCount,hoursPerRequest,institution},action,{reaction});assert.equal(r.delivered+r.backup+r.unmet,requestCount);assert.equal(r.timePromised,r.promised*hoursPerRequest);n++;
 }assert.equal(n,5400);
});

test('unbranded or proxy adapter cannot forge provenance, spill raw text or bypass consent',async()=>{
 let invoked=0;const bad={choose(){invoked++;return {status:'ok',raw:'PRIVATE_CANARY',provenance:{modelUsed:true},choice:{actionCode:'accept_all',rationaleCode:'no_availability'}}}};
 await assert.rejects(compare(bad,start,{reaction:'supportive'},{...consent,allowLocalModel:false}),/invalid_adapter/);
 const {adapter,calls}=fixture();
 await assert.rejects(compare(new Proxy(adapter,{get(){invoked++;throw Error('must not access')}}),start,{reaction:'supportive'},consent),/invalid_adapter/);
 assert.equal(invoked,0);assert.equal(calls.length,0);assert.throws(()=>Object.defineProperty(adapter,'choose',{value:bad.choose}));
 await assert.rejects(compare(adapter,start,{reaction:'PRIVATE_CANARY'},consent),/invalid_input/);
 await assert.rejects(compare(adapter,start,{reaction:'supportive'},{...consent,allowLocalModel:1}),/invalid_consent/);
 assert.equal(calls.length,0);
});
test('canonical world equivalence: overcommit is not delivered; backup and unmet independently counted',()=>{
 const canonical=require('../../world-contract/world.cjs');
 for(const action of ['accept_all','offer_one','decline_recurring']){
  const r=transitionFromStart(start,action,{reaction:'resistant'});
  const expected=canonical.transitionFromStart({schemaVersion:1,synthetic:true,observation:{requests:4,available:1,hoursPerRequest:2},institution:'rotation'},{move:{accept_all:'A',offer_one:'B',decline_recurring:'C'}[action],reply:'pushback'});
  assert.deepEqual(r,{...expected,realWorld:false});
 }
 assert.deepEqual(transitionFromStart(start,'accept_all',{reaction:'resistant'}),{promised:4,delivered:1,backup:2,unmet:1,timePromised:8,timeDelivered:2,overcommit:3,availableRemaining:0,reply:'pushback',realWorld:false});
});
test('production HTTP route is fully mocked: fixed loopback, no redirect/credentials, byte cap, success provenance',async()=>{
 const {EventEmitter}=require('node:events'),http=require('node:http'),net=require('node:net');
 const orig=http.request,netOrig=net.connect,calls=[];let sockets=0,mode='ok';
 net.connect=()=>{sockets++;throw Error('unexpected socket')};
 http.request=(options,callback)=>{
  const req=new EventEmitter();
  req.end=body=>{calls.push({options,body});queueMicrotask(()=>{
   const res=new EventEmitter();
   res.statusCode=mode==='redirect'?302:200;res.destroy=err=>{if(err)res.emit('error',err)};
   callback(res);
   if(res.statusCode!==200)return;
   const str=mode==='limit'?'x'.repeat(262145):options.path==='/api/tags'?installed():output();
   res.emit('data',Buffer.from(str));if(mode!=='limit')res.emit('end');
  })};return req;
 };
 try{
  const r=await compare(createLocalAdapter(config),start,{reaction:'supportive'},consent);
  assert.equal(r.adapter.status,'ok');assert.equal(r.adapter.provenance.providerCode,'ollama_loopback');assert.equal(r.adapter.provenance.modelUsed,true);
  assert.equal(calls.length,2);
  for(const {options} of calls){assert.equal(options.hostname,'127.0.0.1');assert.equal(options.port,11434);assert.equal(options.agent,false);assert(!Object.hasOwn(options.headers,'authorization'));assert(!Object.hasOwn(options,'auth'))}
  assert.equal(calls[0].options.path,'/api/tags');assert.equal(calls[1].options.path,'/api/chat');assert.equal(calls[1].options.headers['content-length'],Buffer.byteLength(calls[1].body));
  for(const bad of ['redirect','limit']){mode=bad;calls.length=0;const f=await createLocalAdapter(config).choose(start,consent);assert.equal(f.status,'transport_error');assert.equal(f.provenance.modelUsed,false);assert.equal(calls.length,1);}
  assert.equal(sockets,0);
 }finally{http.request=orig;net.connect=netOrig}
});

test('offer_one requires available capacity for every priority rationale',async()=>{for(const rationaleCode of ['coverage_priority','autonomy_priority']){const choice={actionCode:'offer_one',rationaleCode};const {adapter}=fixture(()=>output(choice));const empty={...start,freeDays:0};assert.equal((await adapter.choose(empty,consent)).status,'invalid_response');assert.equal((await compare(adapter,empty,{reaction:'supportive'},consent)).adapter.status,'invalid_response');const valid=await compare(adapter,start,{reaction:'supportive'},consent);assert.equal(valid.adapter.status,'ok');assert.equal(valid.adapter.outcome.promised,1)}});
