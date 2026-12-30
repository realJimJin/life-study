'use strict';
const http=require('node:http');
const {observeStart,validateChoice,ownData,enumOf,int,ACTIONS,RATIONALES}=require('./world.cjs');
const branded=new WeakSet();
const MODELS=Object.freeze(['llama3.2:3b','qwen2.5:3b']);
const HOST='127.0.0.1',PORT=11434;
const MAX_REQUEST=8192,MAX_RESPONSE=262144; // bytes, not characters
const PATHS=Object.freeze({'/api/tags':'GET','/api/chat':'POST'});
const FORMAT=Object.freeze({type:'object',properties:{actionCode:{type:'string',enum:ACTIONS},rationaleCode:{type:'string',enum:RATIONALES}},required:['actionCode','rationaleCode'],additionalProperties:false});
const INSTRUCTIONS='Fictional community translator exercise. Choose one action: accept_all requests, offer_one only if one free day exists, or decline_recurring. Choose stated rationale code only; within_availability requires offer_one and a free day, no_availability requires decline_recurring and zero free days. Other rationale codes describe coverage or autonomy priorities. No claims of human prediction. Return JSON matching the provided schema.';
const fail=code=>{throw new Error(code)};
function digestOk(v){return typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)&&/[^0]/.test(v)}
function config(raw){
 const c=ownData(raw,['model','expectedDigest','timeoutMs'],'invalid_config');
 enumOf(c.model,MODELS,'invalid_config');
 if(!digestOk(c.expectedDigest))fail('invalid_config');
 int(c.timeoutMs,1,120000,'invalid_config');return c;
}
// Fixed routes only, no redirects, proxies, credentials, model pull, or caller-supplied URLs.
// AbortSignal covers total request time. Response cap applies while streaming bytes.
function localTransport(path,method,body,signal){
 if(PATHS[path]!==method||(method==='GET'&&body!==undefined)||(method==='POST'&&(typeof body!=='string'||Buffer.byteLength(body)>MAX_REQUEST)))return Promise.reject(new Error('invalid_request'));
 return new Promise((resolve,reject)=>{
  const req=http.request({hostname:HOST,port:PORT,path,method,agent:false,signal,headers:{accept:'application/json',...(body===undefined?{}:{'content-type':'application/json','content-length':Buffer.byteLength(body)})}},res=>{
   if(res.statusCode!==200){res.destroy();reject(new Error('http_error'));return;}
   let size=0;const chunks=[];
   res.on('data',chunk=>{size+=chunk.length;if(size>MAX_RESPONSE){res.destroy(new Error('response_limit'));return;}chunks.push(chunk)});
   res.on('end',()=>resolve(Buffer.concat(chunks).toString('utf8')));
   res.on('error',reject);
  });
  req.on('error',reject);req.end(body);
 });
}
function parseLimited(value){
 if(typeof value!=='string'||Buffer.byteLength(value)>MAX_RESPONSE)fail('invalid_response');
 try{return JSON.parse(value)}catch{fail('invalid_response')}
}
function isLocalInstalled(payload,c){
 if(!payload||!Array.isArray(payload.models))return false;
 const matches=payload.models.filter(m=>m&&m.name===c.model&&m.model===c.model);
 // Pinned digest checks unchanged local manifest at preflight, not cryptographic attestation of daemon.
 return matches.length===1&&matches[0].digest===c.expectedDigest&&Number.isSafeInteger(matches[0].size)&&matches[0].size>0&&
  !Object.hasOwn(matches[0],'remote_model')&&!Object.hasOwn(matches[0],'remote_host');
}
function result(payload,start,c){
 if(!payload||payload.model!==c.model||payload.done!==true||payload.done_reason!=='stop'||!payload.message||payload.message.role!=='assistant'||typeof payload.message.content!=='string'||Buffer.byteLength(payload.message.content)>2048)fail('invalid_response');
 // No thinking, tool calls or other content is ever returned or retained. Reject any nonempty tool response.
 if(payload.message.tool_calls!==undefined&&(!Array.isArray(payload.message.tool_calls)||payload.message.tool_calls.length!==0))fail('invalid_response');
 return validateChoice(parseLimited(payload.message.content),start);
}
function validateConsent(raw){const consent=ownData(raw,['allowLocalModel','cloudDisabledConfirmed'],'invalid_consent');for(const v of Object.values(consent))if(typeof v!=='boolean')fail('invalid_consent');return consent}
class Adapter {
 #transport;#config;#fixture;#inflight=false;
 constructor(raw,transport,fixture){this.#config=config(raw);this.#transport=transport;this.#fixture=fixture;branded.add(this);Object.freeze(this)}
 async choose(raw,rawConsent){
  const start=observeStart(raw),consent=validateConsent(rawConsent);
  const c=this.#config;let requested=false,preflight=false;
  const report=(status,choice)=>Object.freeze({status,provenance:Object.freeze({providerCode:this.#fixture?'transport_fixture':'ollama_loopback',modelCode:c.model,modelDigest:c.expectedDigest,preflightPassed:preflight,requestAttempted:requested,modelResponseValidated:!this.#fixture&&status==='ok',modelUsed:!this.#fixture&&status==='ok'}),...(choice?{choice}:{}),rationaleIsSelfReport:true});
  if(!consent.allowLocalModel)return report('not_opted_in');
  if(!consent.cloudDisabledConfirmed)return report('local_only_not_confirmed');
  if(this.#inflight)return report('busy');
  this.#inflight=true;
  const controller=new AbortController(),signal=controller.signal;
  let timer;
  const task=(async()=>{
   try{
    const installed=parseLimited(await this.#transport('/api/tags','GET',undefined,signal));
    if(signal.aborted)return report('timeout');
    if(!isLocalInstalled(installed,c))return report('model_not_installed_or_mismatch');
    preflight=true;
    const body=JSON.stringify({model:c.model,messages:[{role:'system',content:INSTRUCTIONS},{role:'user',content:JSON.stringify(start)}],format:FORMAT,stream:false,think:false,keep_alive:0,options:{num_predict:96,temperature:0}});
    if(Buffer.byteLength(body)>MAX_REQUEST)return report('invalid_request');
    requested=true;
    const rawOutput=await this.#transport('/api/chat','POST',body,signal);
    if(signal.aborted)return report('timeout');
    try{return report('ok',result(parseLimited(rawOutput),start,c))}catch{return report('invalid_response')}
   }catch{return report(signal.aborted?'timeout':'transport_error')}
   finally{this.#inflight=false}
  })();
  const timeout=new Promise(resolve=>{timer=setTimeout(()=>{resolve(report('timeout'));controller.abort()},c.timeoutMs)});
  try{return await Promise.race([task,timeout])}finally{clearTimeout(timer)}
 }
}
const trustedChoose=Adapter.prototype.choose;
function chooseTrusted(adapter,start,consent){if(!branded.has(adapter))fail('invalid_adapter');return Reflect.apply(trustedChoose,adapter,[start,consent])}
function createLocalAdapter(config){return new Adapter(config,localTransport,false)}
// Test-only injectable transport; cannot produce real-model provenance.
function createFixtureAdapter(config,transport){if(typeof transport!=='function')fail('invalid_config');return new Adapter(config,transport,true)}
module.exports={createLocalAdapter,createFixtureAdapter,chooseTrusted,validateConsent,MODELS};
