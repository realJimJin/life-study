'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto'),{spawn}=require('node:child_process');
const {preparePlan,runContractFixture,runAuthorized,UPLOAD_PLAN}=require('../transport.cjs');
const fixture=require('../fixture-manifest.json');
const assetPlan={projectId:'project_fixture123',rgbAssetId:'asset_fixtureRGB',depthAssetId:'asset_fixtureDepth',rgbSha256:fixture.rgbSha256,depthSha256:fixture.depthSha256,approvedUpload:true,verifiedReadyAssets:true};
const quote=()=>({enabled:true,taskStorageApproved:true,keyProjectBindingConfirmed:true,quoteSource:'signed_in_rate_card_operator_attested',projectId:assetPlan.projectId,task:'atlasGenerate',requestHash:preparePlan(assetPlan).requestHash,quoteCredits:700,approvedCredits:700,hardCeilingCredits:1000,issuedAtMs:0,expiresAtMs:1000});
const root=()=>fs.mkdtempSync(path.join(os.tmpdir(),'atlas-contract-'));
const output='asset_fixtureOutput',op='op_fixture001',name='accounts/acct_fixture/projects/'+assetPlan.projectId+'/operations/'+op,p=preparePlan(assetPlan),target=p.body.targetCameras[0];
const rgb={id:assetPlan.rgbAssetId,state:'READY',width:960,height:720,mimeType:'image/png',sizeBytes:String(fixture.rgbBytes),kind:'IMAGE'};
const depth={id:assetPlan.depthAssetId,state:'READY',width:960,height:720,mimeType:'image/png',sizeBytes:String(fixture.depthBytes),kind:'DEPTH'};
const generated={id:output,state:'READY',width:960,height:720,mimeType:'image/png',kind:'IMAGE',url:'https://example.invalid/PRIVATE_CANARY'};
function transport(mode='success'){
 const calls=[];const pending={id:op,name,metadata:{task:'atlasGenerate'},done:false,error:null,response:null};
 const complete={...pending,done:true,response:{frames:[{imageAsset:{assetId:output,url:'https://example.invalid/PRIVATE_CANARY'},camera:target}],promptUsed:'PRIVATE_CANARY'}};
 const send=(status,value)=>({status,text:JSON.stringify(value)});
 return {calls,fn:async(method,route,body,idempotency)=>{
  calls.push({method,route,body,idempotency});
  if(route.endsWith(rgb.id))return send(200,mode==='wrong_input_size'?{...rgb,width:959}:rgb);
  if(route.endsWith(depth.id))return send(200,depth);
  if(route.endsWith(output))return send(200,mode==='wrong_output_size'?{...generated,height:719}:generated);
  if(method==='POST'){
   if(mode==='payment_required')return send(402,{error:'PRIVATE_CANARY'});
   if(mode==='unknown_post')throw Error('PRIVATE_CANARY');
   if(mode==='bad_metadata')return send(201,{...complete,metadata:{task:'atlasChisel'}});
   if(mode==='bad_camera')return send(201,{...complete,response:{frames:[{imageAsset:{assetId:output},camera:{...target,intrinsics:{...target.intrinsics,width:959}}}]}});
   if(mode==='invalid_id')return send(201,{...complete,id:'op_../PRIVATE_CANARY'});
   if(mode==='wrong_project')return send(201,{...complete,name:name.replace(assetPlan.projectId,'project_other')});
   if(mode==='terminal_failure')return send(201,{...pending,done:true,error:{message:'PRIVATE_CANARY'}});
   if(mode==='forever'||mode==='pending_success'||mode==='id_mismatch')return send(201,pending);
   return send(201,complete)
  }
  if(mode==='forever')return send(200,pending);
  if(mode==='id_mismatch')return send(200,{...complete,id:'op_other'});
  return send(200,complete);
 }};
}
const withRoot=async fn=>{const r=root();try{return await fn(r)}finally{fs.rmSync(r,{recursive:true,force:true})}};
const journal=(r,n)=>JSON.parse(fs.readFileSync(path.join(r,crypto.createHash('sha256').update(assetPlan.projectId).digest('hex'),n),'utf8'));
const run=(r,t,extra={})=>runContractFixture({assetPlan,approval:quote(),journalRoot:r,transport:t.fn,now:1,...extra});
test('default dry-run plan only, fixed RGBD body and separate upload plan',async()=>{const d=await runAuthorized({assetPlan});assert.equal(d.status,'dry_run');assert.equal(d.realAtlasCalled,false);assert.equal(UPLOAD_PLAN.uploadImplemented,false);assert.equal(UPLOAD_PLAN.requiresSeparateApproval,true);assert.equal(p.body.contextFrames.length,1);assert.equal(p.body.targetCameras.length,1);assert.equal(p.body.returnDepth,false);assert.equal(p.body.purgeContentOnOperationCompletion,true);assert.equal(p.body.targetCameras[0].extrinsics.position[0],.5);let invoked=0;const raw=Object.defineProperty({assetPlan},'key',{get(){invoked++;return 'PRIVATE_CANARY'},enumerable:true});assert.equal((await runAuthorized(raw)).status,'invalid_plan');assert.equal(invoked,0)});
test('exact approval and quote expiry/cap fail before journal reservation or transport',()=>withRoot(async r=>{
 for(const change of [{enabled:false},{taskStorageApproved:false},{keyProjectBindingConfirmed:false},{quoteCredits:699},{approvedCredits:699},{requestHash:'f'.repeat(64)},{hardCeilingCredits:699},{hardCeilingCredits:5001},{expiresAtMs:1}]){
  const t=transport();const x=await run(r,t,{approval:{...quote(),...change}});assert.notEqual(x.status,'success');assert.equal(t.calls.length,0)
 }
 assert.equal((await run(r,transport(),{assetPlan:{...assetPlan,approvedUpload:false}})).status,'not_authorized');assert.equal(fs.readdirSync(r).length,0);
}));
test('mock contract: exact fixed routes, accepted ID and strict image/camera resolution, no credentials/raw data',()=>withRoot(async r=>{
 const t=transport('pending_success'),x=await run(r,t);assert.equal(x.status,'success');assert.equal(x.fixture,true);assert.equal(x.realAtlasCalled,false);assert.equal(x.chargedCredits,0);
 assert.deepEqual(t.calls.map(c=>[c.method,c.route]),[['GET','/api/v2/assets/'+rgb.id],['GET','/api/v2/assets/'+depth.id],['POST','/api/v2/tasks:atlasGenerate'],['GET','/api/v2/operations/'+op],['GET','/api/v2/assets/'+output]]);
 assert.deepEqual(JSON.parse(t.calls[2].body),p.body);assert.match(t.calls[2].idempotency,/^[a-f0-9]{64}$/);assert.deepEqual(journal(r,'received.json'),{operationId:op,verification:'unverified'});assert.equal(journal(r,'accepted.json').operationId,op);assert.equal(journal(r,'terminal.json').status,'success');assert(!JSON.stringify([x,journal(r,'reserved.json'),journal(r,'accepted.json'),journal(r,'terminal.json')]).includes('PRIVATE_CANARY'));
 assert.equal((await run(r,t)).status,'already_reserved');assert.equal(t.calls.length,5)
}));
test('wrong input prevents POST; wrong camera/grid/asset output fail closed after reservation, ID retained when accepted',async()=>{
 for(const [mode,status,accepted] of [['wrong_input_size','asset_mismatch',false],['bad_camera','camera_mismatch',true],['wrong_output_size','asset_mismatch',true],['terminal_failure','provider_failure',true],['bad_metadata','invalid_response',true],['wrong_project','invalid_response',false],['id_mismatch','invalid_response',true],['forever','timeout',true],['payment_required','payment_required',false],['unknown_post','transport_error',false]]){
  await withRoot(async r=>{const t=transport(mode),x=await run(r,t);assert.equal(x.status,status);assert.equal(x.accepted,accepted);assert.equal(journal(r,'terminal.json').status,status);assert.equal(t.calls.filter(c=>c.method==='POST').length,mode==='wrong_input_size'?0:1);assert(t.calls.filter(c=>c.route.includes('/operations/')).length<=3);if(accepted)assert.equal(journal(r,'accepted.json').operationId,op);assert(!JSON.stringify(x).includes('PRIVATE_CANARY'));assert.equal((await run(r,t)).status,'already_reserved')})
 }
});
test('cross-process exclusive reservation survives process crash and refuses duplicate POST',()=>withRoot(async r=>{
 const m=path.resolve(__dirname,'../transport.cjs');
 const input=JSON.stringify({assetPlan,approval:quote(),journalRoot:r,now:1});
 const script="const {runContractFixture}=require(process.argv[1]);const args=JSON.parse(process.argv[2]);runContractFixture({...args,transport:async(method)=>{if(method==='GET')process.exit(17);throw Error('unexpected')}}).then(r=>console.log(JSON.stringify(r)))";
 const call=()=>new Promise((resolve,reject)=>{const child=spawn(process.execPath,['-e',script,m,input],{stdio:['ignore','pipe','pipe']});let text='';child.stdout.on('data',d=>text+=d);child.on('error',reject);child.on('exit',code=>resolve({code,text}))});
 const rs=await Promise.all([call(),call()]);assert.equal(rs.filter(x=>x.code===17).length,1);assert.equal(rs.filter(x=>x.code===0&&JSON.parse(x.text).status==='already_reserved').length,1);assert.equal(journal(r,'reserved.json').task,'atlasGenerate');const t=transport();assert.equal((await run(r,t)).status,'already_reserved');assert.equal(t.calls.length,0);
}));
test('all tests are mock-only, no real key or socket/network invocation',()=>withRoot(async r=>{
 const http=require('node:http'),https=require('node:https'),net=require('node:net');let attempts=0;const old=[global.fetch,http.request,https.request,net.connect,net.createConnection];const deny=()=>{attempts++;throw Error('NO_NETWORK')};
 try{global.fetch=http.request=https.request=net.connect=net.createConnection=deny;const t=transport();assert.equal((await run(r,t)).status,'success');assert.equal((await runAuthorized({assetPlan})).status,'dry_run');assert.equal(attempts,0)}finally{[global.fetch,http.request,https.request,net.connect,net.createConnection]=old}
}));

test('ambiguous POST crash leaves durable reservation and prevents replacement submission',()=>withRoot(async r=>{
 const m=path.resolve(__dirname,'../transport.cjs');
 const input=JSON.stringify({assetPlan,approval:quote(),journalRoot:r,now:1});
 const responses=JSON.stringify({[assetPlan.rgbAssetId]:rgb,[assetPlan.depthAssetId]:depth});
 const script="const {runContractFixture}=require(process.argv[1]);const args=JSON.parse(process.argv[2]),assets=JSON.parse(process.argv[3]);runContractFixture({...args,transport:async(method,route)=>{if(method==='POST')process.exit(19);return {status:200,text:JSON.stringify(assets[route.split('/').pop()])}}}).then(r=>console.log(JSON.stringify(r)))";
 const code=await new Promise((resolve,reject)=>{const child=spawn(process.execPath,['-e',script,m,input,responses],{stdio:'ignore'});child.on('error',reject);child.on('exit',resolve)});
 assert.equal(code,19);assert.equal(journal(r,'reserved.json').task,'atlasGenerate');const t=transport();assert.equal((await run(r,t)).status,'already_reserved');assert.equal(t.calls.length,0);
}));

test('production HTTPS wrapper is socket-free mocked: fixed host, paths, headers, 12s timeout, no leaked fake secret',()=>withRoot(async r=>{
 const {EventEmitter}=require('node:events'),https=require('node:https'),net=require('node:net');
 const fakeSecret='test_only_not_a_real_atlas_key';const t=transport();const calls=[],timeouts=[];
 const oldReq=https.request,oldConnect=net.connect,oldCreate=net.createConnection,oldTimeout=AbortSignal.timeout;
 let sockets=0;
 net.connect=net.createConnection=()=>{sockets++;throw Error('NO_SOCKET')};
 AbortSignal.timeout=ms=>{timeouts.push(ms);return oldTimeout.call(AbortSignal,ms)};
 https.request=(options,callback)=>{
  const request=new EventEmitter();request.end=body=>{calls.push({options,body});queueMicrotask(async()=>{
   const result=await t.fn(options.method,options.path,body,options.headers['Idempotency-Key']);
   const res=new EventEmitter();res.statusCode=result.status;res.destroy=()=>{};callback(res);res.emit('data',Buffer.from(result.text));res.emit('end');
  })};return request;
 };
 try{
  const now=Date.now(),a={...quote(),issuedAtMs:now-1,expiresAtMs:now+60000};
  const x=await runAuthorized({assetPlan,approval:a,journalRoot:r,key:fakeSecret,allowLive:true});assert.equal(x.status,'success');assert.equal(x.providerRoute,'live_https_selected');assert.equal(x.transportAttempted,true);assert.equal(x.chargedCredits,'unknown');assert.equal(x.keyProjectBindingOperatorAttested,true);assert.equal(sockets,0);
  assert.deepEqual(calls.map(c=>[c.options.method,c.options.path]),[['GET','/api/v2/assets/'+rgb.id],['GET','/api/v2/assets/'+depth.id],['POST','/api/v2/tasks:atlasGenerate'],['GET','/api/v2/assets/'+output]]);
  assert.equal(timeouts.length,4);assert(timeouts.every(ms=>ms===12000));
  for(const {options,body} of calls){assert.equal(options.hostname,'api.atlas.worldlabs.ai');assert.equal(options.port,443);assert.equal(options.agent,false);assert(options.signal instanceof AbortSignal);assert.equal(options.headers['WLT-Api-Key'],fakeSecret);assert.equal(options.headers.Accept,'application/json');assert(!options.path.includes(fakeSecret));if(options.method==='POST'){assert.equal(options.headers['Content-Type'],'application/json');assert.equal(options.headers['Content-Length'],Buffer.byteLength(body));assert.match(options.headers['Idempotency-Key'],/^[a-f0-9]{64}$/)}else{assert.equal(options.headers['Idempotency-Key'],undefined);assert.equal(body,undefined)}}
  const logged=JSON.stringify([x,journal(r,'reserved.json'),journal(r,'accepted.json'),journal(r,'terminal.json')]);assert(!logged.includes(fakeSecret));assert(!logged.includes('PRIVATE_CANARY'));assert.equal(journal(r,'reserved.json').keyProjectBindingOperatorAttested,true)
 }finally{https.request=oldReq;net.connect=oldConnect;net.createConnection=oldCreate;AbortSignal.timeout=oldTimeout}
}));
test('production HTTPS mock refuses redirects; timeout, transport error and byte excess sanitize fake secret',async()=>{
 const {EventEmitter}=require('node:events'),https=require('node:https'),net=require('node:net');const fakeSecret='test_only_not_a_real_atlas_key';
 for(const [mode,expected] of [['redirect','provider_failure'],['timeout','timeout'],['error','transport_error'],['oversize','invalid_response']]){
  await withRoot(async r=>{
   const oldReq=https.request,oldConnect=net.connect,oldCreate=net.createConnection,oldTimeout=AbortSignal.timeout;let requests=0,sockets=0;
   net.connect=net.createConnection=()=>{sockets++;throw Error('NO_SOCKET')};
   AbortSignal.timeout=ms=>{assert.equal(ms,12000);if(mode==='timeout'){const c=new AbortController();c.abort();return c.signal}return oldTimeout.call(AbortSignal,ms)};
   https.request=(options,callback)=>{
    requests++;const req=new EventEmitter();req.end=()=>queueMicrotask(()=>{
      if(mode==='timeout'||mode==='error'){req.emit('error',new Error(fakeSecret));return}
      const res=new EventEmitter();res.statusCode=mode==='redirect'?302:200;res.headers={location:'https://example.invalid/'+fakeSecret};res.destroy=()=>{};callback(res);
      if(mode==='oversize'){res.emit('data',Buffer.alloc(256*1024+1));res.emit('end')}
    });return req;
   };
   try{
    const now=Date.now(),a={...quote(),issuedAtMs:now-1,expiresAtMs:now+60000};
    const x=await runAuthorized({assetPlan,approval:a,journalRoot:r,key:fakeSecret,allowLive:true});assert.equal(x.status,expected);assert.equal(requests,1);assert.equal(sockets,0);assert(!JSON.stringify([x,journal(r,'reserved.json'),journal(r,'terminal.json')]).includes(fakeSecret));assert(!Object.hasOwn(journal(r,'terminal.json'),'url'))
   }finally{https.request=oldReq;net.connect=oldConnect;net.createConnection=oldCreate;AbortSignal.timeout=oldTimeout}
  });
 }
});

test('mismatched project keeps separate unverified receipt, invalid ID never recorded or exposed',async()=>{
 for(const mode of ['wrong_project','invalid_id'])await withRoot(async r=>{
  const t=transport(mode),x=await run(r,t);assert.equal(x.status,'invalid_response');assert.equal(x.accepted,false);
  const dir=path.join(r,crypto.createHash('sha256').update(assetPlan.projectId).digest('hex'));
  assert(!fs.existsSync(path.join(dir,'accepted.json')));
  if(mode==='wrong_project'){assert.deepEqual(journal(r,'received.json'),{operationId:op,verification:'unverified'});assert.deepEqual(x.recovery,{receivedOperationId:op,verification:'unverified',journalDurable:true})}
  else{assert(!fs.existsSync(path.join(dir,'received.json')));assert(!Object.hasOwn(x,'recovery'))}
  assert(!JSON.stringify(x).includes('PRIVATE_CANARY'));assert.equal(t.calls.filter(c=>c.method==='POST').length,1);assert.equal(t.calls.length,3);
  assert.equal((await run(r,t)).status,'already_reserved');assert.equal(t.calls.length,3)
 })
});
test('accepted record write fails after durable unverified receipt; no acceptance or repeat POST',()=>withRoot(async r=>{
 const t=transport(),originalOpen=fs.openSync,originalWrite=fs.writeFileSync;let acceptFd,faulted=false;
 fs.openSync=function(file,...args){const fd=originalOpen.call(fs,file,...args);if(typeof file==='string'&&file.endsWith('/accepted.json'))acceptFd=fd;return fd};
 fs.writeFileSync=function(file,...args){if(file===acceptFd&&!faulted){faulted=true;const e=new Error('PRIVATE_CANARY');e.code='EIO';throw e}return originalWrite.call(fs,file,...args)};
 let x;try{x=await run(r,t)}finally{fs.openSync=originalOpen;fs.writeFileSync=originalWrite}
 assert(faulted);assert.equal(x.status,'journal_unavailable');assert.equal(x.accepted,false);assert.deepEqual(x.recovery,{receivedOperationId:op,verification:'unverified',journalDurable:true});
 assert.deepEqual(journal(r,'received.json'),{operationId:op,verification:'unverified'});const dir=path.join(r,crypto.createHash('sha256').update(assetPlan.projectId).digest('hex'));assert.equal(fs.readFileSync(path.join(dir,'accepted.json'),'utf8'),'');assert.equal(journal(r,'terminal.json').status,'journal_unavailable');assert(!JSON.stringify(x).includes('PRIVATE_CANARY'));
 assert.equal(t.calls.length,3);assert.equal((await run(r,t)).status,'already_reserved');assert.equal(t.calls.length,3)
}));
test('receipt cannot be durably synced: preserve ID only as unverified private result; no acceptance',()=>withRoot(async r=>{
 const t=transport(),originalOpen=fs.openSync,originalSync=fs.fsyncSync;let receiptFd,faulted=false;
 fs.openSync=function(file,...args){const fd=originalOpen.call(fs,file,...args);if(typeof file==='string'&&file.endsWith('/received.json'))receiptFd=fd;return fd};
 fs.fsyncSync=function(fd){if(fd===receiptFd&&!faulted){faulted=true;const e=new Error('PRIVATE_CANARY');e.code='EIO';throw e}return originalSync.call(fs,fd)};
 let x;try{x=await run(r,t)}finally{fs.openSync=originalOpen;fs.fsyncSync=originalSync}
 assert(faulted);assert.equal(x.status,'journal_unavailable');assert.equal(x.accepted,false);assert.deepEqual(x.recovery,{receivedOperationId:op,verification:'unverified',journalDurable:false});
 const dir=path.join(r,crypto.createHash('sha256').update(assetPlan.projectId).digest('hex'));assert(!fs.existsSync(path.join(dir,'accepted.json')));
 assert(!JSON.stringify(x).includes('PRIVATE_CANARY'));assert.equal(t.calls.length,3);assert.equal((await run(r,t)).status,'already_reserved');assert.equal(t.calls.length,3)
}));
test('journal creation failure occurs before requests and never invents recovery evidence',()=>withRoot(async r=>{
 const t=transport(),notDir=path.join(r,'not-directory');fs.writeFileSync(notDir,'fixture');
 const x=await run(r,t,{journalRoot:notDir});assert.equal(x.status,'journal_unavailable');assert(!Object.hasOwn(x,'recovery'));assert.equal(x.realAtlasCalled,false);assert.equal(t.calls.length,0)
}));
