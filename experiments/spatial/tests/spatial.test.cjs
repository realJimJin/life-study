'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const {BOUNDS,LOCATIONS,ACTION_LOCATION,blocked,movePose,nearest,canReplay,spawn,cubeMesh,perspective,view,scene}=require('../spatial.cjs');
const sample=require('../sample.json'),{execFileSync}=require('node:child_process'),html=fs.readFileSync(path.join(__dirname,'../dist/index.html'),'utf8');
test('actual 3D mesh has 36 vertices, 6 face normals, perspective camera and positioned objects',()=>{
 const m=cubeMesh();assert.equal(m.length,36*6);assert.equal(new Set(Array.from({length:36},(_,i)=>Array.from(m.slice(i*6+3,i*6+6)).join(','))).size,6);
 const p=perspective(Math.PI/3,16/9,.1,80);assert.equal(p.length,16);assert.equal(p[11],-1);assert(p[0]>0&&p[5]>p[0]);const v=view(spawn());assert.equal(v[13],-1.75);
 const objects=scene();assert(objects.length>50);for(const l of LOCATIONS)assert(objects.some(o=>o.pos[0]===l.x&&o.pos[2]===l.z&&o.scale[1]===l.h));
});
test('buildings and boundaries block walk but entrances remain accessible',()=>{
 for(const l of LOCATIONS){assert(blocked(l.x,l.z));assert(!blocked(l.entryX,l.entryZ));assert.equal(nearest({x:l.entryX,z:l.entryZ}).id,l.id)}
 assert(blocked(BOUNDS.maxX+1,0));assert(blocked(0,BOUNDS.minZ-1));assert(!blocked(0,0));
 let p={x:-13,z:-5.7,yaw:0};for(let i=0;i<100;i++)p=movePose(p,1,0,.05);assert(!blocked(p.x,p.z));assert(p.z>-6.1);
});
test('all four entrances reachable by walking from origin; no teleport needed',()=>{
 for(const l of LOCATIONS){let p=spawn();const aim=(x,z)=>{for(let i=0;i<300&&Math.hypot(x-p.x,z-p.z)>.2;i++){p.yaw=Math.atan2(x-p.x,-(z-p.z));p=movePose(p,1,0,.03)}assert(Math.hypot(x-p.x,z-p.z)<.3);assert(!blocked(p.x,p.z))};aim(l.entryX,0);aim(l.entryX,l.entryZ);assert.equal(nearest(p).id,l.id);for(const [action,site] of Object.entries(ACTION_LOCATION))assert.equal(canReplay(p,action),site===l.id)}
});
test('movement bounded by time and diagonal speed, rejects invalid pose',()=>{
 const p=spawn(),a=movePose(p,1,0,5),b=movePose(p,1,1,.05);assert(Math.hypot(a.x,a.z)<=.261);assert(Math.hypot(b.x,b.z)<=.261);assert.throws(()=>movePose({...p,x:NaN},1,0,.03),/invalid_pose/);
});
test('embedded actual replay fixture matches society output and all recorded moves map to spatial locations',()=>{
 const f=JSON.parse(html.match(/<script type="application\/json" id="fixture">([\s\S]*?)<\/script>/)[1]);assert.deepEqual(f,sample);assert.deepEqual(sample,JSON.parse(execFileSync(process.execPath,[path.join(__dirname,'../../society/demo.cjs')],{encoding:'utf8',timeout:10000,maxBuffer:2*1024*1024})));
 for(const t of sample.scenarios[0].trajectories)for(const h of t.report.history){assert(LOCATIONS.some(l=>l.id===ACTION_LOCATION[h.action]));assert(h.before.legalActions.includes(h.action))}
 assert(html.includes("getContext('webgl'"));assert(html.includes('gl.drawArrays(gl.TRIANGLES'));assert(html.includes("connect-src 'none'"));assert(!/\b(fetch|XMLHttpRequest|localStorage|sessionStorage|indexedDB|sendBeacon|WebSocket)\s*[.(]/.test(html));
});

test('shared shader varyings explicitly agree in mediump precision; state labels distinguish next-day dawn',()=>{
 const varying='varying mediump vec3 vColor;varying mediump float vDepth;';
 assert.equal(html.split(varying).length-1,2);assert(html.includes('after dawn events, before action'));assert(html.includes('End of day 30, after final action.'));
 const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];assert.equal(scripts.length,2);for(const s of scripts)new vm.Script(s[1]);
});

test('focused buttons accept mapped navigation; keyboard blur releases only its own input',()=>{
 const emitter=(tagName,key)=>({tagName,dataset:{key},handlers:new Map(),addEventListener(name,fn){this.handlers.set(name,fn)},setPointerCapture(){},fire(name,event={}){this.handlers.get(name)?.({target:this,preventDefault(){},...event})}});
 const forward=emitter('BUTTON','forward'),right=emitter('BUTTON','right'),reset=emitter('BUTTON'),input=emitter('INPUT'),select=emitter('SELECT'),window=emitter(),document=emitter();document.hidden=false;document.querySelectorAll=()=>[forward,right];
 const start=html.indexOf('const keys=new Set()'),end=html.indexOf('let pose=',start),handlerStart=html.indexOf('const mapping='),handlerEnd=html.indexOf("canvas.addEventListener('pointerdown'",handlerStart);assert(start>=0&&end>start&&handlerStart>=0&&handlerEnd>handlerStart);
 const ctx={window,document};vm.runInNewContext(html.slice(start,end)+html.slice(handlerStart,handlerEnd)+';globalThis.checkHeld=held;',ctx);const active=ctx.checkHeld;
 let prevented=false;window.fire('keydown',{target:reset,key:'w',preventDefault(){prevented=true}});assert(prevented);assert(active('forward'));window.fire('keyup',{target:reset,key:'w'});assert(!active('forward'));
 window.fire('keydown',{target:input,key:'w'});window.fire('keydown',{target:select,key:'w'});assert(!active('forward'));
 forward.fire('keydown',{key:' '});assert(active('forward'));forward.fire('blur');right.fire('keyup',{key:' '});window.fire('keyup',{target:right,key:' '});assert(!active('forward'));
 forward.fire('pointerdown',{pointerId:1});forward.fire('keydown',{key:'Enter'});assert(active('forward'));forward.fire('blur');assert(active('forward'));forward.fire('pointerup');assert(!active('forward'));
 forward.fire('keydown',{key:'Enter'});forward.fire('keyup',{key:'w'});assert(active('forward'));forward.fire('keyup',{key:'Enter'});assert(!active('forward'));
 forward.fire('pointerdown',{pointerId:2});window.fire('keydown',{target:reset,key:'d'});right.fire('keydown',{key:' '});window.fire('blur');assert(!active('forward')&&!active('sideRight')&&!active('right'));
});
