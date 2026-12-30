'use strict';
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),{test}=require('node:test'),assert=require('node:assert/strict');
const html=fs.readFileSync(path.join(__dirname,'../dist/index.html'),'utf8'),fixture=fs.readFileSync(path.join(__dirname,'../sample.json'),'utf8');
const script=html.match(/<script>\s*([\s\S]+?)<\/script>/)[1];
function run(doc){const ctx={module:{exports:{}},TextEncoder};if(doc)ctx.document=doc;vm.runInNewContext(script,ctx);return ctx.module.exports}
const {parse}=run();const raw=JSON.parse(fixture);
test('included actual synthetic demo reproduces both outcomes and six trace rows',()=>{
 assert(html.includes(fixture));const v=parse(fixture);assert.equal(v.branches.baseline.outcome.promised,1);assert.equal(v.branches.adapter.outcome.promised,4);assert.equal(v.branches.adapter.outcome.delivered,1);assert.equal(v.branches.adapter.outcome.overcommit,3);assert.equal(v.branches.adapter.modelUsed,false);assert.equal(v.tree.length,6);assert.equal(v.tree[0].label,'replay');
});
test('strict import rejects raw fields, arbitrary enum text, invalid arithmetic, malformed IDs and time, oversized content',()=>{
 const mutations=[x=>{x.trace.spans[0].attributes.raw='<img src=x onerror=alert(1)>'},x=>{x.trace.spans[0].attributes.reply='PRIVATE_CANARY'},x=>{x.trace.spans[0].traceId='x'.repeat(32)},x=>{x.trace.spans[0].endTimeUnixNano='0'},x=>{x.comparison.adapter.outcome.extra='PRIVATE_CANARY'},x=>{x.trace.spans[0].events[0].attributes.private='PRIVATE_CANARY'}];
 for(const mutate of mutations){const x=structuredClone(raw);mutate(x);assert.throws(()=>parse(JSON.stringify(x)),/invalid_trace/)}
 assert.throws(()=>parse(' '.repeat(131073)),/invalid_trace/);
});
test('bare imported trace can report but cannot independently verify claimed real model provenance',()=>{
 const t=structuredClone(raw.trace);const inv=t.spans.find(x=>x.name==='invocation'),d=t.spans.find(x=>x.name==='decision'&&x.attributes.mode==='adapter');inv.attributes.provider='ollama_loopback';inv.attributes.modelUsed=true;d.attributes.modelUsed=true;
 const v=parse(JSON.stringify(t));assert.equal(v.branches.adapter.modelUsed,true);assert.equal(v.branches.adapter.provider,'ollama_loopback');
});
class E{
 constructor(tag='div'){this.tag=tag;this.children=[];this.style={};this.textContent='';this.hidden=false;this.listeners={}}
 appendChild(e){this.children.push(e)}replaceChildren(...e){this.children=e;this.textContent=''}addEventListener(k,f){this.listeners[k]=f}setAttribute(){}
 set innerHTML(_){throw Error('HTML sink not permitted')}
}
const textOf=e=>e.textContent+e.children.map(textOf).join(' ');
test('offline DOM rendering only via text nodes, imported provenance explicit and clear removes data',()=>{
 const ids={};const doc={createElement:t=>new E(t),getElementById:k=>ids[k]??(ids[k]=new E())};doc.getElementById('fixture').textContent=fixture;
 const api=run(doc);assert.equal(ids.content.hidden,false);assert.match(textOf(ids.status),/Included synthetic run/);assert.match(textOf(ids.cards),/Scripted transport fixture/);
 const t=structuredClone(raw.trace);const inv=t.spans.find(x=>x.name==='invocation'),d=t.spans.find(x=>x.name==='decision'&&x.attributes.mode==='adapter');inv.attributes.provider='ollama_loopback';inv.attributes.modelUsed=true;d.attributes.modelUsed=true;
 api.render(api.parse(JSON.stringify(t)),false);assert.match(textOf(ids.status),/unverified/);assert.match(textOf(ids.cards),/Claimed local model response/);api.clear();assert.equal(ids.content.hidden,true);assert.equal(ids.cards.children.length,0);
 assert(!/\b(fetch|XMLHttpRequest|localStorage|sessionStorage|indexedDB|sendBeacon|WebSocket)\s*[.(]/.test(script));assert(html.includes("connect-src 'none'"));assert(!/https?:\/\//.test(html));
});
test('file input size gate and late read cannot override cleared page',async()=>{
 const ids={};const doc={createElement:t=>new E(t),getElementById:k=>ids[k]??(ids[k]=new E())};doc.getElementById('fixture').textContent=fixture;const api=run(doc);
 let resolve;const f={size:fixture.length,text:()=>new Promise(r=>resolve=r)};const pending=ids.file.listeners.change({target:{files:[f]}});api.clear();resolve(fixture);await pending;assert.equal(ids.content.hidden,true);
 let oversizedReads=0;await ids.file.listeners.change({target:{files:[{size:131073,text(){oversizedReads++;return Promise.resolve(fixture)}}]}});assert.equal(oversizedReads,0);assert.match(textOf(ids.status),/Invalid or unsupported/);
});

test('skipped-consent trace rejects attempted or preflight claims',()=>{
 for(const reason of ['not_opted_in','local_only_not_confirmed','busy']){
  const t=structuredClone(raw.trace); const inv=t.spans.find(x=>x.name==='invocation'),d=t.spans.find(x=>x.name==='decision'&&x.attributes.mode==='adapter');
  t.spans=t.spans.filter(x=>!(x.name==='transition'&&x.parentSpanId===d.spanId));
  d.attributes={mode:'adapter',status:reason,modelUsed:false};d.events=[];
  inv.attributes={status:reason,provider:'transport_fixture',modelUsed:false,preflight:false,attempted:false};
  assert.equal(parse(JSON.stringify(t)).branches.adapter.status,reason);
  inv.attributes.preflight=true;inv.attributes.attempted=true;assert.throws(()=>parse(JSON.stringify(t)),/invalid_trace/);
  inv.attributes.attempted=false;assert.throws(()=>parse(JSON.stringify(t)),/invalid_trace/);
 }
});

test('bare transition arithmetic is checked independently of wrapper consistency',()=>{const t=structuredClone(raw.trace);assert.doesNotThrow(()=>parse(JSON.stringify(t)));const tr=t.spans.find(s=>s.name==='transition');assert.equal(tr.attributes.delivered,1);tr.attributes.delivered=3;assert.throws(()=>parse(JSON.stringify(t)),/invalid_trace/)});
