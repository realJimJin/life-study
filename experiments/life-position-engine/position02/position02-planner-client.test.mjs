import test from 'node:test';
import assert from 'node:assert/strict';
import {Worker as NodeWorker} from 'node:worker_threads';
import {createPlanner} from './position02-planner-client.mjs';
import {create,candidateLines} from './position-02.mjs';
class FakeWorker { terminated=false;request=null;postMessage(x){this.request=x;}terminate(){this.terminated=true;}reply(data){this.onmessage({data});} }
const workerFixture=()=>{const workers=[];const planner=createPlanner(()=>{const w=new FakeWorker();workers.push(w);return w;});return {planner,workers};};
test('request IDs, supersession, stale result and stale worker error are ignored',async()=>{
 const {planner,workers}=workerFixture();const first=planner.request({day:1},{});const cancelled=assert.rejects(first,{name:'AbortError'});const second=planner.request({day:2},{});await cancelled;
 assert.equal(workers[0].terminated,true);assert.equal(workers[1].request.id,2);assert.equal(workers[1].request.state.day,2);
 const expected={lines:[{actions:['rest']}]};workers[0].reply({id:1,result:{lines:[]}});workers[0].onerror({preventDefault(){}});workers[1].reply({id:1,result:{lines:[]}});
 assert.equal(workers[1].terminated,false);workers[1].reply({id:2,result:expected});assert.deepEqual(await second,expected);assert.equal(workers[1].terminated,true);
});
test('cancel and worker failures are explicit; new request can recover',async()=>{
 const {planner,workers}=workerFixture();const p=planner.request({},{}),cancelled=assert.rejects(p,{name:'AbortError'});planner.cancel();await cancelled;assert.equal(workers[0].terminated,true);
 const a=planner.request({},{}),bad=assert.rejects(a,/bad position/);workers[1].reply({id:2,error:'bad position'});await bad;assert.equal(workers[1].terminated,true);
 const b=planner.request({},{}),broken=assert.rejects(b,/invalid result/);workers[2].reply({id:3,result:{}});await broken;
 const c=planner.request({},{}),cloneError=assert.rejects(c,/could not return/);workers[3].onmessageerror();await cloneError;
 const d=planner.request({},{}),startup=assert.rejects(d,/failed to start/);workers[4].onerror({preventDefault(){}});await startup;
 const e=planner.request({},{});workers[5].reply({id:6,result:{lines:[]}});assert.deepEqual(await e,{lines:[]});
 const unavailable=createPlanner(()=>{throw Error('worker unavailable');});await assert.rejects(unavailable.request({},{}),/Background search is unavailable/);
 const failedPost=createPlanner(()=>({postMessage(){throw Error('clone');},terminate(){}}));await assert.rejects(failedPost.request({},{}),/could not receive/);
});
function nodeBrowserWorker(){
 const url=new URL('./position02-planner.worker.mjs',import.meta.url).href;
 const w=new NodeWorker(`const {parentPort}=require('node:worker_threads');globalThis.self={postMessage:data=>parentPort.postMessage(data)};import(${JSON.stringify(url)}).then(()=>{parentPort.on('message',data=>self.onmessage({data}));});`,{eval:true});
 const api={postMessage:x=>w.postMessage(x),terminate:()=>{void w.terminate();}};
 w.on('message',data=>api.onmessage?.({data}));w.on('messageerror',()=>api.onmessageerror?.());w.on('error',e=>api.onerror?.(e));return api;
}
test('exact worker entrypoint returns identical deterministic results to synchronous engine',async()=>{
 const planner=createPlanner(nodeBrowserWorker),state=create({horizon:7}),options={goals:{maxMissed:0,minPrototype:4},priority:['maxMissed','minPrototype'],width:12};
 const copy=structuredClone(state),expected=candidateLines(state,options);assert.deepEqual(await planner.request(state,options),expected);assert.deepEqual(state,copy);
});
