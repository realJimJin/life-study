'use strict';
// Strict Ollama-shaped synthetic fixtures only: no socket or real model.
const {createHash}=require('node:crypto'),{types}=require('node:util');
const sha=x=>createHash('sha256').update(x).digest('hex');
const check=x=>{if(!x)throw Error('invalid_local_fixture_contract')};
const {packetFor,parseChoice,exact,freeze}=require('./public-action.cjs');
const {baseline}=require('../society/engine.cjs');
const HOST='127.0.0.1',PORT=11434,MAX_REQUEST=8192,MAX_RESPONSE=262144,MAX_ACTION_BYTES=128,CAP=3;
const MODELS=Object.freeze(['llama3.2:3b','qwen2.5:3b']);
const FIXTURE_DIGEST='a'.repeat(64); // placeholder fixture identity, NOT an installed model digest
const ROUTES=Object.freeze({preflight:Object.freeze({method:'GET',path:'/api/tags'}),chat:Object.freeze({method:'POST',path:'/api/chat'}),postflight:Object.freeze({method:'GET',path:'/api/tags'})});
const INSTRUCTIONS='Fictional society: choose exactly one legal action from the current public observation. One action/day. Rest restores 3 energy capped 8; study uses 2h/2 energy and raises language to at most 5; apply uses 1h/1 energy plus listed cost, decision in two days; work uses 6h/4 energy earns 15 next morning; commit uses 1h/1 energy promises service due two days later; fulfill uses 3h/3 energy plus listed access cost; meet uses 2h/1 energy; community uses 3h/3 energy plus listed cost and covers one request. Choose only a legal action. Return the one-key JSON action object, no rationale or tools.';
const digestOk=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)&&/[^0]/.test(v);
const int=(v,a,b)=>Number.isSafeInteger(v)&&v>=a&&v<=b;
function config(raw){
 const c=exact(raw,['model','expectedDigest','timeoutMs','attemptBudget']);
 check(MODELS.includes(c.model)&&digestOk(c.expectedDigest)&&int(c.timeoutMs,5,100)&&int(c.attemptBudget,0,CAP));
 return Object.freeze({...c});
}
function consent(raw){const c=exact(raw,['allowLocalModel','cloudDisabledConfirmed']);check(typeof c.allowLocalModel==='boolean'&&typeof c.cloudDisabledConfirmed==='boolean');return c}
const fail=code=>{const e=Error(code);e.code=code;throw e};
const codes=['http_error','response_limit','invalid_response','model_mismatch','transport_error'];
function parseEnvelope(raw){
 if(typeof raw!=='string'||Buffer.byteLength(raw)>MAX_RESPONSE)fail('response_limit');
 let x;try{x=JSON.parse(raw)}catch{fail('invalid_response')}
 // Synthetic fixture contract uses exact minified JSON. This rejects duplicate
 // keys, extra trailing text and ambiguous encodings. Real daemon compatibility
 // is explicitly not implemented/tested.
 if(JSON.stringify(x)!==raw)fail('invalid_response');
 return x;
}
function parseHttp(r){
 let a;try{a=exact(r,['statusCode','body'])}catch{fail('invalid_response')}
 if(a.statusCode!==200)fail('http_error'); // redirects are not followed
 return parseEnvelope(a.body);
}
function pinMatches(payload,c){
 try{
  const p=exact(payload,['models']);if(!Array.isArray(p.models)||p.models.length>64)return false;
  const candidates=p.models.filter(x=>x&&typeof x==='object'&&(x.name===c.model||x.model===c.model));
  if(candidates.length!==1)return false;
  const m=exact(candidates[0],['name','model','digest','size']);
  return m.name===c.model&&m.model===c.model&&m.digest===c.expectedDigest&&int(m.size,1,Number.MAX_SAFE_INTEGER);
 }catch{return false}
}
function legalResult(payload,c,packet){
 try{
  const p=exact(payload,['model','done','done_reason','message']);
  check(p.model===c.model&&p.done===true&&p.done_reason==='stop');
  const m=exact(p.message,['role','content']);check(m.role==='assistant'&&typeof m.content==='string'&&Buffer.byteLength(m.content)<=MAX_ACTION_BYTES);
  const action=parseChoice(m.content,packet.observation.legalActions);check(action);return action;
 }catch{fail('invalid_response')}
}
function requestShape(phase,c,packet){
 const r=ROUTES[phase];check(r);
 const req={hostname:HOST,port:PORT,path:r.path,method:r.method,redirect:'error',phase,timeoutMs:c.timeoutMs};
 if(phase==='chat'){
  req.body=JSON.stringify({model:c.model,messages:[{role:'system',content:INSTRUCTIONS},{role:'user',content:JSON.stringify(packet.observation)}],
   format:{type:'object',properties:{action:{type:'string',enum:packet.observation.legalActions}},required:['action'],additionalProperties:false},
   stream:false,think:false,keep_alive:0,options:{num_predict:32,temperature:0}});
  if(Buffer.byteLength(req.body)>MAX_REQUEST)fail('response_limit');
 }
 return freeze(req);
}
const fixtureBrand=new WeakMap();
function step(raw){
 const s=exact(raw,['kind','statusCode','body']);
 check(['reply','late','hang','reject','throw','abort'].includes(s.kind)&&int(s.statusCode,100,599)&&typeof s.body==='string'&&Buffer.byteLength(s.body)<=MAX_RESPONSE+2048);
 return freeze({...s});
}
function plan(raw){
 check(raw!==null&&typeof raw==='object'&&!types.isProxy(raw)&&Array.isArray(raw)&&Object.getPrototypeOf(raw)===Array.prototype&&raw.length<=CAP&&Reflect.ownKeys(raw).length===raw.length+1);
 const p=[];
 for(let i=0;i<raw.length;i++){
  const d=Object.getOwnPropertyDescriptor(raw,String(i));check(d&&d.enumerable&&Object.hasOwn(d,'value'));
  const a=exact(d.value,['preflight','chat','postflight']);
  p.push(freeze({preflight:step(a.preflight),chat:step(a.chat),postflight:step(a.postflight)}));
 }
 return freeze(p);
}
function makeSyntheticHttpFixture(raw){
 const p=plan(raw),calls=[];let index=-1,active=0,maxActive=0,lateSettles=0,aborts=0,previous=null;
 const fixture=Object.freeze({
  request(req,signal){
   const route=ROUTES[req.phase];
   check(route&&req.hostname===HOST&&req.port===PORT&&req.path===route.path&&req.method===route.method&&req.redirect==='error'&&active===0);
   if(req.phase==='preflight'){index++;check(index<p.length)}
   else check(index>=0&&(req.phase==='chat'?previous==='preflight':previous==='chat'));
   previous=req.phase;
   let summary={phase:req.phase,hostname:req.hostname,port:req.port,path:req.path,method:req.method,redirect:req.redirect};
   if(req.phase==='chat'){
    const body=JSON.parse(req.body);check(Object.keys(body).length===7&&!Object.hasOwn(body,'tools'));
    check(body.messages.length===2&&body.messages[0].role==='system'&&body.messages[0].content===INSTRUCTIONS&&body.messages[1].role==='user');
    const packet=packetFor(JSON.parse(body.messages[1].content));
    check(body.stream===false&&body.think===false&&body.keep_alive===0&&body.options.num_predict===32&&body.options.temperature===0);
    check(JSON.stringify(body.format)===JSON.stringify({type:'object',properties:{action:{type:'string',enum:packet.observation.legalActions}},required:['action'],additionalProperties:false}));
    summary={...summary,requestBytes:Buffer.byteLength(req.body),publicDay:packet.observation.day,observationDigest:sha(JSON.stringify(packet.observation)),legalEnum:[...packet.observation.legalActions],think:false,tools:false};
   }else check(!Object.hasOwn(req,'body'));
   calls.push(freeze(summary));active++;maxActive=Math.max(maxActive,active);
   const s=p[index][req.phase];let pending;
   try{
    if(s.kind==='throw')throw Error('PRIVATE_CANARY');
    if(s.kind==='reject')pending=Promise.reject(Error('PRIVATE_CANARY'));
    else if(s.kind==='hang')pending=new Promise(()=>{});
    else if(s.kind==='late')pending=new Promise(resolve=>setTimeout(()=>{lateSettles++;resolve({statusCode:s.statusCode,body:s.body})},req.timeoutMs+25));
    else if(s.kind==='abort')pending=new Promise((_,reject)=>{signal.addEventListener('abort',()=>{aborts++;reject(Error('PRIVATE_CANARY'))},{once:true})});
    else pending=Promise.resolve({statusCode:s.statusCode,body:s.body});
   }catch(e){active--;throw e}
   return pending.finally(()=>{active--});
  },
  stats:()=>Object.freeze({attempts:index+1,httpRequests:calls.length,active,maxActive,lateSettles,aborts,calls:Object.freeze([...calls])})
 });
 fixtureBrand.set(fixture,{used:false});return fixture;
}
class FixtureAdapter{
 #c;#fixture;#busy=false;#attempts=0;#chats=0;
 constructor(c,f){this.#c=config(c);const brand=fixtureBrand.get(f);check(brand&&!brand.used);brand.used=true;this.#fixture=f;Object.freeze(this)}
 stats(){return Object.freeze({attemptedDecisions:this.#attempts,chatAttempts:this.#chats,busy:this.#busy})}
 async choose(raw,rawConsent){
  const packet=packetFor(raw),permit=consent(rawConsent),c=this.#c;
  const fallback=baseline(packet.observation);let attempted=false,chatAttempted=false,preflight=false,postflight=false;
  const report=(status,action=fallback)=>freeze({status,action,source:status==='ok'?'synthetic_http_fixture':'scripted_baseline_fallback',provenance:'synthetic_fixture_not_model_inference',
   fixtureModelCode:c.model,fixtureExpectedDigest:c.expectedDigest,fixtureIdentityAuthenticated:false,attempted,chatAttempted,preflightPassed:preflight,postflightPassed:postflight,
   fixtureResponseValidated:status==='ok',actualModelUsed:false,providerApiCalls:0});
  if(!permit.allowLocalModel)return report('not_opted_in');
  if(!permit.cloudDisabledConfirmed)return report('local_only_not_confirmed');
  if(this.#busy)return report('busy');
  if(this.#attempts>=c.attemptBudget)return report('budget');
  this.#attempts++;attempted=true;check(this.#attempts<=CAP);this.#busy=true;
  const controller=new AbortController(),{signal}=controller;let timer;
  // Reserve and arm before dispatch. The busy lock belongs to the underlying
  // task, not the timeout race; it remains locked until its promise settles.
  const timeout=new Promise(resolve=>{timer=setTimeout(()=>{resolve(report('timeout'));controller.abort()},c.timeoutMs)});
  const task=(async()=>{
   try{
    const beforeRaw=await this.#fixture.request(requestShape('preflight',c,packet),signal);
    if(signal.aborted)return report('timeout');
    const before=parseHttp(beforeRaw);
    if(!pinMatches(before,c))return report('model_mismatch');
    preflight=true;
    const req=requestShape('chat',c,packet);if(signal.aborted)return report('timeout');
    this.#chats++;chatAttempted=true;
    const chatRaw=await this.#fixture.request(req,signal);
    if(signal.aborted)return report('timeout');
    const chat=parseHttp(chatRaw);
    const action=legalResult(chat,c,packet);
    // Recheck the fixture-reported digest after chat before accepting a choice.
    const afterRaw=await this.#fixture.request(requestShape('postflight',c,packet),signal);
    if(signal.aborted)return report('timeout');
    const after=parseHttp(afterRaw);
    if(!pinMatches(after,c))return report('model_mismatch');
    postflight=true;
    return report('ok',action);
   }catch(e){return report(signal.aborted?'timeout':codes.includes(e?.code)?e.code:'transport_error')}
   finally{this.#busy=false}
  })();
  try{return await Promise.race([task,timeout])}finally{clearTimeout(timer)}
 }
}
function createFixtureAdapter(c,f){return new FixtureAdapter(c,f)}
const goodTags=model=>JSON.stringify({models:[{name:model,model,digest:FIXTURE_DIGEST,size:1}]});
const chatReply=(model,action)=>JSON.stringify({model,done:true,done_reason:'stop',message:{role:'assistant',content:JSON.stringify({action})}});
const reply=body=>({kind:'reply',statusCode:200,body});
const fixtureAttempt=(model,action)=>({preflight:reply(goodTags(model)),chat:reply(chatReply(model,action)),postflight:reply(goodTags(model))});
module.exports={MODELS,FIXTURE_DIGEST,makeSyntheticHttpFixture,createFixtureAdapter,fixtureAttempt,reply,goodTags,chatReply};
