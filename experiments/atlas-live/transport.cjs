'use strict';
const https=require('node:https');
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {types}=require('node:util');
const fixture=require('./fixture-manifest.json');
const HOST='api.atlas.worldlabs.ai',PREFIX='/api/v2',TASK='atlasGenerate',MAX_CREDITS=5000,MAX_BYTES=256*1024;
const CODES=Object.freeze(['dry_run','not_authorized','invalid_plan','quote_expired','budget_stop','journal_unavailable','already_reserved','invalid_response','provider_failure','payment_required','auth_failed','conflict','rate_limited','transport_error','timeout','asset_mismatch','camera_mismatch','success']);
class SafeError extends Error{constructor(code){super(CODES.includes(code)?code:'provider_failure');this.code=this.message}}
const fail=code=>{throw new SafeError(code)},check=(v,c='invalid_plan')=>{if(!v)fail(c)};
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const token=(s,p)=>typeof s==='string'&&s.length<=125&&new RegExp('^'+p+'[a-zA-Z0-9_-]{1,110}$').test(s);
const assetId=s=>token(s,'asset_')&&!s.startsWith('asset_mock_');
const opId=s=>token(s,'op_')&&!s.startsWith('op_mock_');
const projectId=s=>token(s,'project_')&&!s.startsWith('project_mock_');
const sha=x=>createHash('sha256').update(x).digest('hex');
const hash=x=>sha(JSON.stringify(x));
function freeze(x){if(x&&typeof x==='object'){for(const v of Object.values(x))freeze(v);Object.freeze(x)}return x}
freeze(fixture);
function data(o,keys,c='invalid_plan'){
 check(o!==null&&typeof o==='object'&&!types.isProxy(o)&&[Object.prototype,null].includes(Object.getPrototypeOf(o)),c);
 const ks=Reflect.ownKeys(o);check(ks.length===keys.length&&keys.every(k=>ks.includes(k)),c);
 const out=Object.create(null);for(const key of keys){const d=Object.getOwnPropertyDescriptor(o,key);check(d&&d.enumerable&&Object.hasOwn(d,'value'),c);out[key]=d.value}return out;
}
function validateAssetPlan(raw){
 const c=data(raw,['projectId','rgbAssetId','depthAssetId','rgbSha256','depthSha256','approvedUpload','verifiedReadyAssets']);
 check(projectId(c.projectId)&&assetId(c.rgbAssetId)&&assetId(c.depthAssetId)&&c.rgbAssetId!==c.depthAssetId);
 check(c.rgbSha256===fixture.rgbSha256&&c.depthSha256===fixture.depthSha256);
 check(typeof c.approvedUpload==='boolean'&&typeof c.verifiedReadyAssets==='boolean');return freeze({...c});
}
const UPLOAD_PLAN=freeze({destination:HOST,projectRequired:true,files:[{kind:'rgb',mime:'image/png',bytes:fixture.rgbBytes,sha256:fixture.rgbSha256},{kind:'depth',mime:'image/png',bytes:fixture.depthBytes,sha256:fixture.depthSha256}],uploadImplemented:false,requiresSeparateApproval:true});
function preparePlan(raw){
 const a=validateAssetPlan(raw),camera=JSON.parse(JSON.stringify(fixture.camera)),target=JSON.parse(JSON.stringify(camera));target.extrinsics.position[0]+=.5;
 const body=freeze({contextFrames:[{imageAsset:{assetId:a.rgbAssetId},depth:{logDepthAsset:{assetId:a.depthAssetId},zMin:fixture.zMin,zMax:fixture.zMax},camera}],targetCameras:[target],prompt:'A fictional unoccupied neighborhood street with simple low-rise library and home buildings, daylight, no people, no readable text.',enhancePrompt:false,returnDepth:false,purgeContentOnOperationCompletion:true});
 const requestHash=hash({project:a.projectId,task:TASK,body,assetDigests:[a.rgbSha256,a.depthSha256]});
 return freeze({assetPlan:a,task:TASK,body,requestHash,uploadPlan:UPLOAD_PLAN});
}
function approval(raw,p,now){
 const q=data(raw,['enabled','taskStorageApproved','keyProjectBindingConfirmed','quoteSource','projectId','task','requestHash','quoteCredits','approvedCredits','hardCeilingCredits','issuedAtMs','expiresAtMs']);
 check(q.enabled===true&&q.taskStorageApproved===true&&q.keyProjectBindingConfirmed===true&&p.assetPlan.approvedUpload===true&&p.assetPlan.verifiedReadyAssets===true,'not_authorized');
 // Both the rate card and key/project binding are operator attestations, not machine verification.
 // The provider derives its project from the key. A mismatched key could incur spend before response validation.
 check(q.quoteSource==='signed_in_rate_card_operator_attested'&&q.projectId===p.assetPlan.projectId&&q.task===TASK&&q.requestHash===p.requestHash);
 check(int(q.quoteCredits,1,MAX_CREDITS)&&int(q.approvedCredits,1,MAX_CREDITS)&&int(q.hardCeilingCredits,1,MAX_CREDITS)&&q.approvedCredits===q.quoteCredits);
 check(q.quoteCredits<=q.hardCeilingCredits,'budget_stop');
 check(int(q.issuedAtMs,0,Number.MAX_SAFE_INTEGER)&&int(q.expiresAtMs,q.issuedAtMs+1,Number.MAX_SAFE_INTEGER));
 check(now>=q.issuedAtMs&&now<q.expiresAtMs,'quote_expired');return freeze({...q});
}
// Dedicated trusted local directory. One pilot reservation per project regardless of plan/quote.
function mkdirSafe(dir){
 try{fs.mkdirSync(dir,{mode:0o700})}catch(e){if(e.code!=='EEXIST')fail('journal_unavailable')}
 let s;try{s=fs.lstatSync(dir)}catch{fail('journal_unavailable')}
 check(s.isDirectory()&&!s.isSymbolicLink()&&(s.mode&0o077)===0,'journal_unavailable');
}
function syncDir(dir){let fd;try{fd=fs.openSync(dir,fs.constants.O_RDONLY|fs.constants.O_DIRECTORY);fs.fsyncSync(fd)}catch{fail('journal_unavailable')}finally{if(fd!==undefined)fs.closeSync(fd)}}
function atomicRecord(dir,name,value){
 let fd;
 try{fd=fs.openSync(path.join(dir,name),fs.constants.O_WRONLY|fs.constants.O_CREAT|fs.constants.O_EXCL|fs.constants.O_NOFOLLOW,0o600);fs.writeFileSync(fd,JSON.stringify(value)+'\n',{encoding:'utf8'});fs.fsyncSync(fd)}
 catch(e){if(e instanceof SafeError)throw e;fail(e.code==='EEXIST'?'already_reserved':'journal_unavailable')}
 finally{if(fd!==undefined)fs.closeSync(fd)}
 syncDir(dir);
}
class ProjectJournal{
 #dir;
 constructor(root,project){
  check(typeof root==='string'&&path.isAbsolute(root)&&projectId(project),'journal_unavailable');
  mkdirSafe(root);const parent=path.dirname(root);syncDir(parent);
  this.#dir=path.join(root,sha(project));mkdirSafe(this.#dir);syncDir(root);
 }
 reserve(p,q,idempotency){
  atomicRecord(this.#dir,'reserved.json',{schema:'atlas-single-operation-v1',task:TASK,projectHash:sha(p.assetPlan.projectId),requestHash:p.requestHash,approvedCredits:q.approvedCredits,hardCeilingCredits:q.hardCeilingCredits,quoteExpiresAtMs:q.expiresAtMs,keyProjectBindingOperatorAttested:q.keyProjectBindingConfirmed,idempotency});
 }
 recordReceived(id){check(opId(id),'invalid_response');atomicRecord(this.#dir,'received.json',{operationId:id,verification:'unverified'})}
 accept(id){check(opId(id),'invalid_response');atomicRecord(this.#dir,'accepted.json',{operationId:id})}
 finish(status){check(CODES.includes(status),'provider_failure');atomicRecord(this.#dir,'terminal.json',{status})}
}
// Only fixed API routes; no upload, signed URLs, redirects, arbitrary remote endpoints, retries or key in query.
function routeAllowed(method,route){
 return method==='POST'&&route===PREFIX+'/tasks:'+TASK||
 method==='GET'&&(route.startsWith(PREFIX+'/assets/')&&assetId(route.slice((PREFIX+'/assets/').length))||route.startsWith(PREFIX+'/operations/')&&opId(route.slice((PREFIX+'/operations/').length)));
}
function makeHttpsTransport(key){
 check(typeof key==='string'&&key.length>=16&&key.length<=512&&/^[A-Za-z0-9_-]+$/.test(key),'not_authorized');
 return async (method,route,body,idempotency)=>{
  check(routeAllowed(method,route),'invalid_plan');
  check(method==='POST'?typeof body==='string'&&Buffer.byteLength(body)<=16384&&/^[a-f0-9]{64}$/.test(idempotency):body===undefined&&idempotency===undefined,'invalid_plan');
  const signal=AbortSignal.timeout(12000);
  return new Promise((resolve,reject)=>{
   const safe=code=>reject(new SafeError(code));let req;
   try{req=https.request({hostname:HOST,port:443,path:route,method,agent:false,signal,headers:{'WLT-Api-Key':key,'Accept':'application/json',...(method==='POST'?{'Content-Type':'application/json','Content-Length':Buffer.byteLength(body),'Idempotency-Key':idempotency}:{})}},res=>{
    if(![200,201].includes(res.statusCode)){res.destroy();return resolve({status:res.statusCode,text:''})}
    let size=0;const chunks=[];
    res.on('data',chunk=>{size+=chunk.length;if(size>MAX_BYTES){safe('invalid_response');res.destroy()}else chunks.push(chunk)});
    res.on('end',()=>resolve({status:res.statusCode,text:Buffer.concat(chunks).toString('utf8')}));
    res.on('aborted',()=>safe(signal.aborted?'timeout':'transport_error'));
    res.on('error',()=>safe(signal.aborted?'timeout':'transport_error'));
   });req.on('error',()=>safe(signal.aborted?'timeout':'transport_error'));req.end(body)}catch{safe('transport_error')}
  });
 };
}
function response(r,expected){
 check(r&&typeof r==='object'&&Number.isInteger(r.status),'invalid_response');
 if(r.status===402)fail('payment_required');if(r.status===401||r.status===403)fail('auth_failed');if(r.status===409)fail('conflict');if(r.status===429)fail('rate_limited');
 check(r.status===expected,'provider_failure');check(typeof r.text==='string'&&Buffer.byteLength(r.text)<=MAX_BYTES,'invalid_response');
 try{return JSON.parse(r.text)}catch{fail('invalid_response')}
}
function assetMetadata(raw,id,expectedBytes,kind){
 check(raw&&raw.id===id&&raw.state==='READY'&&raw.width===960&&raw.height===720,'asset_mismatch');
 if(expectedBytes!==null){check(raw.mimeType==='image/png'&&raw.sizeBytes===String(expectedBytes),'asset_mismatch');check(kind==='depth'?['IMAGE','DEPTH'].includes(raw.kind):raw.kind==='IMAGE','asset_mismatch')}
 else check(raw.kind==='IMAGE'&&['image/png','image/jpeg'].includes(raw.mimeType),'asset_mismatch');
 // GET metadata establishes dimensions/size, not cryptographic proof of byte identity; operator attested input hashes are separate.
}
function closeNumber(a,b,tol=1e-6){return typeof a==='number'&&Number.isFinite(a)&&Math.abs(a-b)<=tol}
function cameraMatches(c,target){
 if(!c||!c.extrinsics||!c.intrinsics)return false;const e=c.extrinsics,t=target.extrinsics,i=c.intrinsics,j=target.intrinsics;
 const vector=(a,b)=>Array.isArray(a)&&a.length===b.length&&a.every((v,n)=>closeNumber(v,b[n]));
 return e.coordinateSystem==='rub'&&vector(e.position,t.position)&&(vector(e.quaternion,t.quaternion)||vector(e.quaternion,t.quaternion.map(x=>-x)))&&i.width===j.width&&i.height===j.height&&['fx','fy','cx','cy'].every(k=>closeNumber(i[k],j[k]));
}
function operationId(raw,project,expected){
 check(raw&&opId(raw.id)&&typeof raw.name==='string'&&new RegExp('^accounts/[A-Za-z0-9_-]+/projects/'+project+'/operations/'+raw.id+'$').test(raw.name)&&(!expected||raw.id===expected),'invalid_response');
 return raw.id;
}
function terminal(raw){
 if(raw.metadata!==null&&raw.metadata!==undefined)check(raw.metadata.task===TASK,'invalid_response');
 check(typeof raw.done==='boolean','invalid_response');
 if(!raw.done){check(raw.error===null&&raw.response===null,'invalid_response');return false}
 if(raw.error!==null){check(raw.response===null,'invalid_response');fail('provider_failure')}
 check(raw.response&&Array.isArray(raw.response.frames)&&raw.response.frames.length===1,'invalid_response');return true;
}
async function execute(p,q,journal,transport,clock=Date.now,pollWait=()=>Promise.resolve()){
 let reserved=false,accepted=false,attempted=false,charged='unknown',status='provider_failure',receivedId,receivedDurable=false;
 const safeResult=(s,extra={})=>freeze({status:s,requestHash:p.requestHash,task:TASK,chargedCredits:charged,transportAttempted:attempted,...extra});
 const call=async(method,route,body,idempotency,expect)=>{try{attempted=true;return response(await transport(method,route,body,idempotency),expect)}catch(e){if(e instanceof SafeError)throw e;fail('transport_error')}};
 try{
  check(clock()<q.expiresAtMs,'quote_expired');
  const idem=hash([p.assetPlan.projectId,TASK,p.requestHash]);journal.reserve(p,q,idem);reserved=true;
  const {rgbAssetId,depthAssetId,projectId:project}=p.assetPlan;
  assetMetadata(await call('GET',PREFIX+'/assets/'+rgbAssetId,undefined,undefined,200),rgbAssetId,fixture.rgbBytes,'rgb');
  assetMetadata(await call('GET',PREFIX+'/assets/'+depthAssetId,undefined,undefined,200),depthAssetId,fixture.depthBytes,'depth');
  check(clock()<q.expiresAtMs,'quote_expired');
  const raw=await call('POST',PREFIX+'/tasks:'+TASK,JSON.stringify(p.body),idem,201);
  // A valid short ID can identify an operation even when project binding or
  // durable acceptance fails. Never treat this separate evidence as acceptance.
  if(raw&&opId(raw.id)){receivedId=raw.id;journal.recordReceived(receivedId);receivedDurable=true}
  const id=operationId(raw,project);journal.accept(id);accepted=true;
  let current=raw;for(let n=0;!terminal(current)&&n<3;n++){
   await pollWait();current=await call('GET',PREFIX+'/operations/'+id,undefined,undefined,200);operationId(current,project,id);
  }
  check(terminal(current),'timeout');
  const f=current.response.frames[0];check(f&&f.imageAsset&&assetId(f.imageAsset.assetId)&&f.imageAsset.assetId!==rgbAssetId&&f.imageAsset.assetId!==depthAssetId,'invalid_response');
  check(cameraMatches(f.camera,p.body.targetCameras[0]),'camera_mismatch');
  assetMetadata(await call('GET',PREFIX+'/assets/'+f.imageAsset.assetId,undefined,undefined,200),f.imageAsset.assetId,null,'output');
  status='success';journal.finish(status);return safeResult(status,{accepted:true,validatedImage:true});
 }catch(e){status=e instanceof SafeError?e.code:'provider_failure';if(reserved){try{journal.finish(status)}catch{/* reservation remains forever, fail closed */}}return safeResult(status,{accepted,...(receivedId&&!accepted?{recovery:{receivedOperationId:receivedId,verification:'unverified',journalDurable:receivedDurable}}:{})})}
}
// Default local-only. Production route is unreachable until separately supplied explicit operator attestation/consent and key.
// Do not invoke from CI or public browser. No asset-upload implementation.
async function runAuthorized(raw={}){
 let p;try{
  check(raw!==null&&typeof raw==='object'&&!types.isProxy(raw)&&[Object.prototype,null].includes(Object.getPrototypeOf(raw)));
  const fields=Reflect.ownKeys(raw);check(fields.every(k=>['assetPlan','approval','journalRoot','key','allowLive'].includes(k)));
  const o=data(raw,fields);p=preparePlan(o.assetPlan);
  if(o.allowLive!==true)return freeze({status:'dry_run',task:TASK,requestHash:p.requestHash,uploadPlan:UPLOAD_PLAN,realAtlasCalled:false});
  const q=approval(o.approval,p,Date.now());const j=new ProjectJournal(o.journalRoot,p.assetPlan.projectId);const t=makeHttpsTransport(o.key);const result=await execute(p,q,j,t,Date.now,()=>new Promise(resolve=>setTimeout(resolve,2000)));return freeze({...result,providerRoute:'live_https_selected',keyProjectBindingOperatorAttested:true})
 }catch(e){return freeze({status:e instanceof SafeError?e.code:'invalid_plan',realAtlasCalled:false})}
}
// Mock-only entry point uses the exact execution contract but never credentials or sockets. Trusted fixture code.
async function runContractFixture({assetPlan,approval:rawApproval,journalRoot,transport,now}){
 try{const p=preparePlan(assetPlan),q=approval(rawApproval,p,now),j=new ProjectJournal(journalRoot,p.assetPlan.projectId);check(typeof transport==='function');const result=await execute(p,q,j,transport,()=>now);return freeze({...result,fixture:true,realAtlasCalled:false,chargedCredits:0})}catch(e){return freeze({status:e instanceof SafeError?e.code:'invalid_plan',fixture:true,realAtlasCalled:false,chargedCredits:0})}
}
module.exports={preparePlan,runAuthorized,runContractFixture,UPLOAD_PLAN,MAX_CREDITS,TASK};
