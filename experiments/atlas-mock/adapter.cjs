'use strict';
const {createHash}=require('node:crypto');
const {types}=require('node:util');
const fs=require('node:fs');
const path=require('node:path');
// The checked-in manifest, not generated output, is the fixture authority.
const manifest=require('./fixture-manifest.json');
const TASK='atlasGenerate',BASE='https://api.atlas.worldlabs.ai/api/v2',LIMIT=5000,MAX_RESPONSE=256*1024;
const TEMPLATE='A fictional unoccupied neighborhood street with simple low-rise library and home buildings, daylight, no people, no readable text.';
const PLAN='plan_mock_atlas_generate_v1';
const SCENARIOS=Object.freeze(['success','pending_success','terminal_failure','pending_failure','payment_required','rate_limited','auth_failed','conflict','transport_error','timeout','bad_response','malformed_terminal','oversize','id_mismatch','path_asset','pending_forever']);
const CODES=Object.freeze(['not_enabled','bad_plan','quote_expired','budget_stop','already_submitted','payment_required','rate_limited','auth_failed','conflict','transport_error','timeout','bad_response','provider_failure','internal_error']);
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const hash=x=>digest(JSON.stringify(x));
const check=(ok,code='bad_plan')=>{if(!ok)throw new AtlasError(code)};
class AtlasError extends Error{constructor(code){super(CODES.includes(code)?code:'internal_error');this.code=this.message}}
function exact(o,keys){
 check(o!==null&&typeof o==='object'&&!types.isProxy(o)&&[Object.prototype,null].includes(Object.getPrototypeOf(o)));
 const ks=Reflect.ownKeys(o);check(ks.length===keys.length&&keys.every(k=>ks.includes(k)));
 const c=Object.create(null);for(const k of keys){const d=Object.getOwnPropertyDescriptor(o,k);check(d&&d.enumerable&&Object.hasOwn(d,'value'));c[k]=d.value}return c;
}
const int=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const freeze=x=>{if(x&&typeof x==='object'){for(const v of Object.values(x))freeze(v);Object.freeze(x)}return x};
freeze(manifest);
function makeBody(){
 // Fixed asset IDs are fixture placeholders ONLY, never real project assets.
 const cam=JSON.parse(JSON.stringify(manifest.camera));
 const target=JSON.parse(JSON.stringify(cam));target.extrinsics.position[0]+=.5;
 return freeze({contextFrames:[{imageAsset:{assetId:'asset_mock_rgb'},depth:{logDepthAsset:{assetId:'asset_mock_depth'},zMin:manifest.zMin,zMax:manifest.zMax},camera:cam}],targetCameras:[target],prompt:TEMPLATE,enhancePrompt:false,returnDepth:false,purgeContentOnOperationCompletion:true});
}
const typedArray=Object.getPrototypeOf(Uint8Array.prototype);
const byteLength=Object.getOwnPropertyDescriptor(typedArray,'byteLength').get;
const backingBuffer=Object.getOwnPropertyDescriptor(typedArray,'buffer').get;
function verifyBuffer(value,expectedBytes,expectedHash){
 // Exact real Buffer bytes only: reject proxies, subclasses, shared backing and
 // added own properties before hashing. Do not invoke caller accessors.
 check(value!==null&&typeof value==='object'&&!types.isProxy(value)&&types.isUint8Array(value)&&Buffer.isBuffer(value)&&Object.getPrototypeOf(value)===Buffer.prototype);
 check(byteLength.call(value)===expectedBytes&&!types.isSharedArrayBuffer(backingBuffer.call(value)));
 check(Reflect.ownKeys(value).length===expectedBytes&&digest(value)===expectedHash,'bad_plan');
}
function verifyLocalAssets(renderedBuffers){
 // Legacy adapter clients use generated files. An explicitly provided pair
 // must validate in memory; invalid input never falls back to disk.
 const asset=n=>fs.readFileSync(path.join(__dirname,'assets',n));
 const pair=renderedBuffers===undefined
  ? {rgbPng:asset('rgb.png'),depthPng:asset('log-depth.png')}
  : exact(renderedBuffers,['rgbPng','depthPng']);
 verifyBuffer(pair.rgbPng,manifest.rgbBytes,manifest.rgbSha256);
 verifyBuffer(pair.depthPng,manifest.depthBytes,manifest.depthSha256);
}
const BODY=makeBody(),REQUEST_HASH=hash({task:TASK,body:BODY,assetDigests:[manifest.rgbSha256,manifest.depthSha256]});
function makeFixtureQuote(credits,issuedAtMs=0,expiresAtMs=60000){
 check(int(credits,1,LIMIT)&&int(issuedAtMs,0,Number.MAX_SAFE_INTEGER)&&int(expiresAtMs,issuedAtMs+1,Number.MAX_SAFE_INTEGER));
 return freeze({source:'mock_rate_card',planId:PLAN,task:TASK,requestHash:REQUEST_HASH,credits,issuedAtMs,expiresAtMs});
}
function quotePlan(raw,nowMs){
 const q=exact(raw,['source','planId','task','requestHash','credits','issuedAtMs','expiresAtMs']);
 check(q.source==='mock_rate_card'&&q.planId===PLAN&&q.task===TASK&&q.requestHash===REQUEST_HASH&&int(q.credits,1,LIMIT)&&int(q.issuedAtMs,0,Number.MAX_SAFE_INTEGER)&&int(q.expiresAtMs,q.issuedAtMs+1,Number.MAX_SAFE_INTEGER));
 check(nowMs>=q.issuedAtMs&&nowMs<q.expiresAtMs,'quote_expired');return freeze({...q});
}
const ID='op_mock_atlas_generate_001',ASSET='asset_mock_generated_view';
function operation(raw,expectedId){
 check(raw&&typeof raw==='object'&&!Array.isArray(raw)&&raw.id===ID&&(!expectedId||raw.id===expectedId)&&typeof raw.done==='boolean','bad_response');
 // The mock emits the documented envelope; terminal failure must be accepted/journaled before classification.
 if(raw.done){check((raw.error===null&&raw.response!==null&&typeof raw.response==='object'&&!Array.isArray(raw.response))||(raw.error!==null&&typeof raw.error==='object'&&raw.response===null),'bad_response')}
 else check(raw.error===null&&raw.response===null,'bad_response');
 return {id:raw.id,done:raw.done,error:raw.error,response:raw.response};
}
function frame(response){
 check(response&&Array.isArray(response.frames)&&response.frames.length===1,'bad_response');
 const f=response.frames[0];check(f&&f.imageAsset&&f.imageAsset.assetId===ASSET,'bad_response');return {assetId:ASSET};
}
function status(code){if(code===402)throw new AtlasError('payment_required');if(code===429)throw new AtlasError('rate_limited');if(code===401||code===403)throw new AtlasError('auth_failed');if(code===409)throw new AtlasError('conflict');check(code===200||code===201,'provider_failure')}
function parse(body){check(typeof body==='string'&&Buffer.byteLength(body)<=MAX_RESPONSE,'bad_response');try{return JSON.parse(body)}catch{throw new AtlasError('bad_response')}}
class Journal{
 #reservation=null;#operation=null;#terminal=null;
 reserve(q,idempotency,ceiling,approved){check(this.#reservation===null,'already_submitted');this.#reservation=freeze({task:TASK,quoteCredits:q.credits,approvedQuoteCredits:approved,hardCeilingCredits:ceiling,quoteExpiresAtMs:q.expiresAtMs,requestHash:q.requestHash,idempotency});}
 accept(id){check(this.#reservation!==null&&this.#operation===null&&id===ID,'bad_response');this.#operation=id}
 finish(code){check(CODES.includes(code)||code==='success');this.#terminal=code}
 snapshot(){return freeze({fixture:true,realAtlasCalled:false,chargedCredits:0,reservedMockCredits:this.#reservation?.quoteCredits??0,reservation:this.#reservation,operationId:this.#operation,terminal:this.#terminal})}
}
function makeMockTransport(scenario){
 check(SCENARIOS.includes(scenario));let postCount=0,pollCount=0;const calls=[];
 const pending={id:ID,done:false,error:null,response:null};
 const success={id:ID,done:true,error:null,response:{frames:[{imageAsset:{assetId:ASSET,url:'https://invalid.example/PRIVATE_CANARY'},camera:BODY.targetCameras[0]}],promptUsed:'PRIVATE_CANARY',requestId:'PRIVATE_CANARY'}};
 const failed={id:ID,done:true,error:{code:'FAIL',message:'PRIVATE_CANARY'},response:null};
 const send=(httpStatus,obj)=>({httpStatus,body:typeof obj==='string'?obj:JSON.stringify(obj)});
 return Object.freeze({
  request(method,route,body,idempotency){
   check((method==='POST'&&route===BASE+'/tasks:'+TASK&&body===BODY&&typeof idempotency==='string')||(method==='GET'&&route===BASE+'/operations/'+ID&&body===null&&idempotency===null),'bad_plan');
   calls.push({method,route:method==='POST'?'atlasGenerate':'operation',...(method==='POST'?{requestHash:REQUEST_HASH,idempotency}:{})});
   if(method==='POST'){
    postCount++;
    if(scenario==='payment_required')return send(402,{error:'PRIVATE_CANARY'});
    if(scenario==='rate_limited')return send(429,{error:'PRIVATE_CANARY'});
    if(scenario==='auth_failed')return send(401,{error:'PRIVATE_CANARY'});
    if(scenario==='conflict')return send(409,{error:'PRIVATE_CANARY'});
    if(scenario==='transport_error')throw new Error('PRIVATE_CANARY');
    if(scenario==='timeout')throw new AtlasError('timeout');
    if(scenario==='bad_response')return send(201,'not json PRIVATE_CANARY');
    if(scenario==='malformed_terminal')return send(201,{id:ID,done:true,error:{message:'PRIVATE_CANARY'},response:{frames:[]}});
    if(scenario==='oversize')return send(201,'x'.repeat(MAX_RESPONSE+1));
    if(scenario==='terminal_failure')return send(201,failed);
    if(scenario==='path_asset')return send(201,{...success,response:{frames:[{imageAsset:{assetId:'asset_../PRIVATE_CANARY'}}]}});
    if(['pending_success','pending_failure','pending_forever','id_mismatch'].includes(scenario))return send(201,pending);
    return send(201,success);
   }
   pollCount++;
   if(scenario==='id_mismatch')return send(200,{...success,id:'op_mock_other'});
   if(scenario==='pending_failure')return send(200,failed);
   if(scenario==='pending_forever')return send(200,pending);
   return send(200,success);
  },
  stats:()=>freeze({postCount,pollCount,calls:calls.map(c=>({...c}))})
 });
}
class MockAtlasAdapter{
 #transport;#journal=new Journal();#renderedBuffers;
 constructor(scenario='success',renderedBuffers){this.#transport=makeMockTransport(scenario);this.#renderedBuffers=renderedBuffers}
 snapshot(){return this.#journal.snapshot()}
 stats(){return this.#transport.stats()}
 execute(raw){
  try{
   const a=exact(raw,['enabled','quote','approvedQuoteCredits','hardCeilingCredits','nowMs']);
   check(a.enabled===true,'not_enabled');check(int(a.approvedQuoteCredits,1,LIMIT)&&int(a.hardCeilingCredits,1,LIMIT)&&int(a.nowMs,0,Number.MAX_SAFE_INTEGER));
   const q=quotePlan(a.quote,a.nowMs);
   check(a.approvedQuoteCredits===q.credits,'bad_plan');check(q.credits<=a.hardCeilingCredits,'budget_stop');
   verifyLocalAssets(this.#renderedBuffers);
   const idempotency=hash([PLAN,TASK,REQUEST_HASH]);this.#journal.reserve(q,idempotency,a.hardCeilingCredits,a.approvedQuoteCredits);
   const request=(method,route,body,idempotency)=>{let r;try{r=this.#transport.request(method,route,body,idempotency)}catch(e){throw new AtlasError(e instanceof AtlasError&&e.code==='timeout'?'timeout':'transport_error')}status(r.httpStatus);return parse(r.body)};
   const accepted=request('POST',BASE+'/tasks:'+TASK,BODY,idempotency);
   check(accepted&&typeof accepted==='object'&&accepted.id===ID,'bad_response');this.#journal.accept(accepted.id);
   let current=operation(accepted);
   const id=current.id;for(let n=0;!current.done&&n<4;n++)current=operation(request('GET',BASE+'/operations/'+id,null,null),id);
   check(current.done,'timeout');check(current.error===null,'provider_failure');
   const result=frame(current.response);this.#journal.finish('success');
   return freeze({status:'success',fixture:true,realAtlasCalled:false,chargedCredits:0,output:result,retention:'mock_reference_not_durable'});
  }catch(e){
   const code=e instanceof AtlasError&&CODES.includes(e.code)?e.code:'internal_error';
   // Preflight refusal or duplicate attempt never overwrites the accepted operation's previous terminal state.
   const j=this.#journal.snapshot();if(j.reservation&&j.terminal===null&&code!=='already_submitted')this.#journal.finish(code);
   return freeze({status:code,fixture:true,realAtlasCalled:false,chargedCredits:0});
  }
 }
}
module.exports={MockAtlasAdapter,makeFixtureQuote,makeBody,REQUEST_HASH,TASK,LIMIT,SCENARIOS};
