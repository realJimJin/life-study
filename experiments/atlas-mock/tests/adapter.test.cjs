'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),crypto=require('node:crypto');
const {MockAtlasAdapter,makeFixtureQuote,makeBody,REQUEST_HASH,TASK,LIMIT}=require('../adapter.cjs');
const {render,encodeDepth,decodeDepth,camera}=require('../render.cjs');
const manifest=require('../assets/manifest.json');
const golden=require('../fixture-manifest.json');
const run=(a,extra={})=>a.execute({enabled:true,quote:makeFixtureQuote(700),approvedQuoteCredits:700,hardCeilingCredits:1000,nowMs:1,...extra});
const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
test('local RGB and depth genuine aligned PNG bytes with correct inverse-log encoding and deterministic pixel geometry',()=>{
 const r=render();assert.deepEqual(manifest,golden);assert.equal(sha(r.rgbPng),manifest.rgbSha256);assert.equal(sha(r.depthPng),manifest.depthSha256);assert.deepEqual(r.manifest,manifest);assert.equal(r.manifest.validPixels+r.manifest.noSurfacePixels,960*720);assert(r.manifest.validPixels>0&&r.manifest.noSurfacePixels>0);
 for(const [b,bit,col] of [[r.rgbPng,8,2],[r.depthPng,16,0]]){assert.equal(b.readUInt32BE(16),960);assert.equal(b.readUInt32BE(20),720);assert.equal(b[24],bit);assert.equal(b[25],col)}
 assert.equal(encodeDepth(0,2,10),0);assert.equal(encodeDepth(2,2,10),65535);assert.equal(encodeDepth(10,2,10),1);assert(Math.abs(decodeDepth(encodeDepth(6,2,10),2,10)-6)<.001)
 const b=r.depthPng;let offset=8,parts=[];while(offset<b.length){const n=b.readUInt32BE(offset),type=b.toString('ascii',offset+4,offset+8);if(type==='IDAT')parts.push(b.subarray(offset+8,offset+8+n));offset+=12+n}
 const pixels=zlib.inflateSync(Buffer.concat(parts));let zero=0;for(let y=0;y<720;y++)for(let x=0;x<960;x++)if(pixels.readUInt16BE(y*(960*2+1)+1+x*2)===0)zero++;assert.equal(zero,manifest.noSurfacePixels);
});
test('one actual documented task body, camera translation, fixed synthetic assets and task quote hash',()=>{
 const b=makeBody();assert.equal(TASK,'atlasGenerate');assert.equal(b.contextFrames.length,1);assert.equal(b.targetCameras.length,1);assert.deepEqual(b.contextFrames[0].camera,camera);assert.equal(b.targetCameras[0].extrinsics.position[0],.5);assert.equal(b.contextFrames[0].depth.logDepthAsset.assetId,'asset_mock_depth');assert.equal(b.contextFrames[0].depth.zMin,manifest.zMin);assert.equal(b.returnDepth,false);assert.equal(b.purgeContentOnOperationCompletion,true);assert.equal(makeFixtureQuote(700).requestHash,REQUEST_HASH);
});
test('exact quote, opt-in, expiry, ceiling and absolute 5000 mock credits before reservation',()=>{
 const cases=[{enabled:false},{quote:{...makeFixtureQuote(700),requestHash:'f'.repeat(64)}},{quote:{...makeFixtureQuote(700),task:'atlasTextToImage'}},{approvedQuoteCredits:699},{nowMs:60000},{hardCeilingCredits:699},{hardCeilingCredits:5001}];
 for(const c of cases){const a=new MockAtlasAdapter();assert.notEqual(run(a,c).status,'success');assert.equal(a.stats().postCount,0);assert.equal(a.snapshot().reservation,null)}
 assert.throws(()=>makeFixtureQuote(5001));const a=new MockAtlasAdapter();assert.equal(run(a,{quote:makeFixtureQuote(LIMIT),approvedQuoteCredits:LIMIT,hardCeilingCredits:LIMIT}).status,'success');
 let getter=0;const bad=Object.defineProperty({...makeFixtureQuote(700)},'credits',{get(){getter++;return 700},enumerable:true});const q=new MockAtlasAdapter();assert.equal(run(q,{quote:bad}).status,'bad_plan');assert.equal(getter,0);assert.equal(q.stats().postCount,0);
});
test('one accepted logical submission, stable idempotency, no retry or charged credits; pending success',()=>{
 const a=new MockAtlasAdapter('pending_success'),r=run(a);assert.equal(r.status,'success');assert.equal(r.realAtlasCalled,false);assert.equal(r.chargedCredits,0);assert.equal(a.stats().postCount,1);assert.equal(a.stats().pollCount,1);assert.equal(a.snapshot().operationId,'op_mock_atlas_generate_001');assert.equal(a.snapshot().reservation.hardCeilingCredits,1000);assert.equal(a.snapshot().reservation.approvedQuoteCredits,700);
 const snapshot=a.snapshot();assert.equal(run(a).status,'already_submitted');assert.deepEqual(a.snapshot(),snapshot);assert.equal(a.stats().postCount,1);const b=new MockAtlasAdapter();run(b);assert.equal(a.snapshot().reservation.idempotency,b.snapshot().reservation.idempotency);
});
test('synchronous/async terminal failures and malformed envelope retain accepted ID; no replacement task',()=>{
 for(const [scenario,expected] of [['terminal_failure','provider_failure'],['pending_failure','provider_failure'],['malformed_terminal','bad_response'],['path_asset','bad_response'],['id_mismatch','bad_response'],['pending_forever','timeout']]){
  const a=new MockAtlasAdapter(scenario),r=run(a);assert.equal(r.status,expected);assert.equal(a.snapshot().terminal,expected);assert.equal(a.snapshot().operationId,'op_mock_atlas_generate_001');assert.equal(a.stats().postCount,1);assert(a.stats().pollCount<=4);assert.equal(run(a).status,'already_submitted');assert.equal(a.stats().postCount,1);
 }
});
test('payment, auth, rate, conflict, transport, timeout, size and invalid JSON stop after one reservation without raw provider leakage',()=>{
 const scenarios=[['payment_required','payment_required'],['rate_limited','rate_limited'],['auth_failed','auth_failed'],['conflict','conflict'],['transport_error','transport_error'],['timeout','timeout'],['oversize','bad_response'],['bad_response','bad_response']];
 for(const [scenario,expected] of scenarios){const a=new MockAtlasAdapter(scenario),r=run(a);assert.equal(r.status,expected);assert.equal(a.snapshot().terminal,expected);assert.equal(a.snapshot().reservedMockCredits,700);assert.equal(a.snapshot().operationId,null);assert.equal(a.stats().postCount,1);assert.equal(a.stats().pollCount,0);assert.equal(run(a).status,'already_submitted');assert(!JSON.stringify([r,a.snapshot(),a.stats()]).includes('PRIVATE_CANARY'))}
});
test('mock response strips signed URL, raw prompt/request IDs and all runtime network routes',()=>{
 const http=require('node:http'),https=require('node:https'),net=require('node:net');const old=[global.fetch,http.request,https.request,net.connect,net.createConnection];let attempts=0;const deny=()=>{attempts++;throw Error('network forbidden')};
 try{global.fetch=http.request=https.request=net.connect=net.createConnection=deny;const a=new MockAtlasAdapter('pending_success'),r=run(a);assert.equal(r.status,'success');assert.equal(attempts,0);const exported=JSON.stringify([r,a.snapshot(),a.stats()]);for(const forbidden of ['PRIVATE_CANARY','https://','WLT-Api-Key','promptUsed','requestId','url'])assert(!exported.includes(forbidden))}finally{[global.fetch,http.request,https.request,net.connect,net.createConnection]=old}
});
