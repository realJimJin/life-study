'use strict';
// Dependency-free test: execute the actual page JavaScript in a small DOM stub.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.resolve(__dirname,'../dist/index.html'),'utf8');
const source = html.match(/<script>([\s\S]*?)<\/script>/)[1];
class Element {
 constructor(tag='div') {this.tag=tag;this.children=[];this.attributes={};this.listeners={};this.value='';this.checked=false;this._text='';}
 set textContent(v){this._text=String(v);this.children=[]}
 get textContent(){return this._text+this.children.map(x=>x.textContent).join(' ')}
 append(...args){this.children.push(...args)}
 replaceChildren(...args){this.children=args;this._text=''}
 setAttribute(k,v){this.attributes[k]=String(v)}
 addEventListener(k,v){this.listeners[k]=v}
 focus(){this.focused=true}
 setCustomValidity(v){this.validationMessage=v}
 reportValidity(){this.reported=true;return !this.validationMessage}
}
const elements=new Map();
const doc={getElementById(id){if(!elements.has(id)) elements.set(id,new Element());return elements.get(id)},createElement(tag){return new Element(tag)},querySelectorAll(){return radios}};
const radios=['none','rotation','paid'].map(v=>Object.assign(new Element('input'),{value:v}));
const sandbox={document:doc,console,assert};
vm.createContext(sandbox);
vm.runInContext(source,sandbox);
const run=js=>vm.runInContext(js,sandbox);
const click=id=>run("$("+JSON.stringify(id)+").onclick()");
const change=(id,value)=>{const el=doc.getElementById(id);el.value=String(value);el.listeners.change({target:el})}
const selectInstitution=v=>{const el=radios.find(x=>x.value===v);el.listeners.change({target:el})};
const displayed=id=>doc.getElementById(id).textContent;
assert.match(displayed('replay'),/4 requested Saturdays, 1 free/);
change('requests',1);change('hours',1);
assert.match(displayed('replay'),/1 Saturday of translation \(1 hour each\)/);
assert.match(displayed('comparison'),/1 Saturday accepted/);
assert.doesNotMatch(displayed('comparison'),/1 Saturdays accepted/);
doc.getElementById('steps').children[3].onclick();
assert.match(displayed('replay'),/accepts 1 request \(1 hour\)/);
click('reset');
assert.match(displayed('replay'),/4 requested Saturdays, 1 free/);
doc.getElementById('steps').children[1].onclick();assert.equal(run('state.step'),1);assert(doc.getElementById('steps').children[1].focused);
doc.getElementById('steps').children[0].onclick();assert(doc.getElementById('steps').children[0].focused);
assert.match(displayed('comparison'), /8h[\s\S]*3 beyond availability[\s\S]*4 \/ 4/);
for(let i=0;i<3;i++)click('next');
assert.equal(run('state.step'),3);
assert.match(displayed('replay'),/requests are covered/);
click('next'); assert.equal(run('state.step'),0);
doc.getElementById('moves').children[1].onclick();
assert.match(displayed('selectedTitle'),/Offer one Saturday/);
assert(doc.getElementById('moves').children[1].focused);
click('resistant');assert.match(displayed('replay'),/One Saturday isn’t enough/);
selectInstitution('rotation'); assert.equal(run('outcome().other'),2); assert.match(displayed('comparison'),/3 \/ 4/);
selectInstitution('paid');assert.equal(run('outcome().other'),3);
for(const [id,v] of Object.entries({responseText:'A fictional reply',extraCoverage:'1',relationshipText:'Uncertain',autonomyText:'Clear limit'}))doc.getElementById(id).value=v;
// Replay-only navigation must not overwrite all four unsaved edits.
const draft=Object.fromEntries(['responseText','extraCoverage','relationshipText','autonomyText'].map(id=>[id,doc.getElementById(id).value]));
for(const navigate of [()=>click('next'),()=>click('prev'),()=>doc.getElementById('steps').children[3].onclick(),()=>doc.getElementById('moves').children[1].onclick(),()=>click('resistant')]){
 navigate();for(const [id,v] of Object.entries(draft))assert.equal(doc.getElementById(id).value,v,id);
}
click('saveOutcome');assert(doc.getElementById('outcomeSummary').focused);assert.equal(run('outcome().uncovered'),2);assert.match(displayed('comparison'),/Uncertain[\s\S]*Clear limit/);
// Empty, rounded, and clamped-to-same counts are normalization only, not context changes.
const unchangedStep=run('state.step'),unchangedOverride=run('JSON.stringify(state.overrides)');
for(const [id,value,expected] of [['hours','',2],['hours','2.2',2],['requests','4.1',4],['available','',1]]){
 change(id,value);assert.equal(Number(doc.getElementById(id).value),expected);assert.equal(run('state.step'),unchangedStep);assert.equal(run('JSON.stringify(state.overrides)'),unchangedOverride);
}
click('prev');assert.match(displayed('replay'),/A fictional reply/);
click('supportive');assert.doesNotMatch(displayed('replay'),/A fictional reply/);
for(const [id,v] of Object.entries({customName:'Guide only',customCount:'0',customAction:'<img src=x onerror=alert(1)>',customAutonomy:'Other option'}))doc.getElementById(id).value=v;
// Validate whitespace-only required controls in order; expose native messages.
for(const id of ['customName','customAction','customAutonomy']){
 const el=doc.getElementById(id),value=el.value;el.value='  ';click('saveCustom');assert.equal(run('state.custom'),null);assert(el.focused&&el.reported);assert.equal(el.attributes['aria-invalid'],'true');assert(el.validationMessage);el.value=value;el.listeners.input();assert.equal(el.attributes['aria-invalid'],'false');assert.equal(el.validationMessage,'');
}
doc.getElementById('customCount').value='9.4';click('saveCustom');assert.equal(doc.getElementById('customCount').value,'5');assert.equal(run('outcome().accepted'),4);
doc.getElementById('customCount').value='-1';click('saveCustom');assert.equal(doc.getElementById('customCount').value,'0');assert(doc.getElementById('customSummary').focused);assert.equal(run('state.selected'),'D');assert.equal(run('outcome().time'),0);
click('next');assert.match(displayed('replay'),/<img src=x onerror=alert\(1\)>/);
// A changed count resets context but does not detach the pending pointer's move/step target.
const heldMove=doc.getElementById('moves').children[1],heldStep=doc.getElementById('steps').children[2];
change('requests',2);assert.equal(run('state.c.requests'),2);assert.equal(run('Object.keys(state.overrides).length'),0);
assert.equal(doc.getElementById('moves').children[1],heldMove);assert.equal(doc.getElementById('steps').children[2],heldStep);
assert.equal(run('state.step'),0);assert.equal(doc.getElementById('steps').children[0].attributes['aria-current'],'step');
heldMove.onclick();assert.equal(run('state.selected'),'B');
const pendingStep=doc.getElementById('steps').children[2];change('hours',3);
assert.equal(doc.getElementById('steps').children[2],pendingStep);pendingStep.onclick();assert.equal(run('state.step'),2);
doc.getElementById('steps').children[0].onclick();
assert.match(displayed('replay'),/2 requested Saturdays, 1 free/);
change('available',-10);assert.equal(run('state.c.available'),0);
doc.getElementById('moves').children[1].onclick();click('resistant');assert.match(displayed('replay'),/expected your help/);assert.doesNotMatch(displayed('replay'),/One Saturday isn’t enough/);
change('hours',99);assert.equal(run('state.c.hours'),10);
click('reset');assert.equal(run('state.c.hours'),2);assert.equal(run('state.c.requests'),4);assert.equal(run('state.custom'),null);
assert.equal(doc.getElementById('comparison').children.length,3);
assert.equal(doc.getElementById('customName').value,'Offer asynchronous help');
assert.equal(doc.getElementById('customCount').value,'1');
assert.equal(doc.getElementById('customAction').value,'I can cover one Saturday and prepare a guide others can use.');
assert.equal(doc.getElementById('customAutonomy').value,'Offers a choice within a stated limit');
assert([...html.matchAll(/<(?:input|textarea)\b[^>]*>/g)].every(m=>m[0].includes('autocomplete="off"')));
const cssColors=Object.fromEntries([...html.matchAll(/--(muted|soft|paper|bg|green|ink):#([0-9a-f]{6})/g)].map(m=>[m[1],m[2]]));
const luminosity=hex=>[0,2,4].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[0.2126,0.7152,0.0722][i],0);
const ratio=(a,b)=>(Math.max(luminosity(a),luminosity(b))+.05)/(Math.min(luminosity(a),luminosity(b))+.05);
for(const bg of ['paper','soft','bg'])for(const fg of ['muted','ink','green'])assert(ratio(cssColors[fg],cssColors[bg])>=4.5,`${fg}/${bg}`);
assert(ratio('ffffff',cssColors.green)>=4.5);
// Exhaustively exercise all finite default conditions.
assert.equal(run(`(()=>{let checks=0;for(let available=0;available<=5;available++)for(let requests=1;requests<=5;requests++)for(let hours=1;hours<=10;hours++)for(const institution of Object.keys(INSTITUTIONS))for(const response of ['supportive','resistant'])for(const move of MOVES){let c={available,requests,hours,institution},o=calculate(move,c,response);assert(o.accepted>=0&&o.other>=0&&o.uncovered>=0);assert.equal(o.accepted+o.other+o.uncovered,requests);assert.equal(o.time,o.accepted*hours);assert.equal(o.outside,Math.max(0,o.accepted-available));checks++}return checks})()`),5400);
// This is a conservative standalone-source guard, not an HTML parser or a
// substitute for the optional real-browser request interception test.
function assertOfflineMarkup(markup) {
 assert(!/<script[^>]+src=|<link[^>]+href=|\bfetch\s*\(|XMLHttpRequest|localStorage|sessionStorage|\binnerHTML\s*=/i.test(markup),'External resources, storage, raw HTML insertion');
 // A single self-contained page needs no resource URLs, even relative ones.
 // Cover passive loads from HTML/SVG attributes, CSS imports and image URLs.
 assert(!/(?:\s|\/)(?:src|srcset|href|xlink:href|poster|data|background|srcdoc)\s*=/i.test(markup)&&
  !/\burl\s*\(|@import\b|(?:-webkit-)?image-set\s*\(/i.test(markup)&&
  !/<meta\b[^>]*\bhttp-equiv\s*=\s*(?:["']\s*)?refresh\b/i.test(markup),
  'External resources, storage, raw HTML insertion');
}
assertOfflineMarkup(html);
for(const injected of [
 '<img src="https://example.invalid/test.png">',
 '<img SRC = //example.invalid/test.png>',
 '<img/src=https://example.invalid/test.png>',
 '<source srcset="https://example.invalid/a.png 1x">',
 '<video poster="https://example.invalid/poster.png"></video>',
 '<svg><image xlink:href="https://example.invalid/a.svg"/></svg>',
 '<object data="https://example.invalid/embed"></object>',
 '<style>.fixture{background:url("https://example.invalid/test.png")}</style>',
 '<style>@import "https://example.invalid/font.css";</style>',
 `<div style="background-image:image-set('https://example.invalid/test.png' 1x)"></div>`
])assert.throws(()=>assertOfflineMarkup(html+injected),/External resources/);
// Exercise the smoke test's error path with a mocked browser only. This does
// not claim to run Chromium or to verify actual browser layout.
async function assertBrowserCleanup() {
 const smoke=fs.readFileSync(path.resolve(__dirname,'browser-smoke.cjs'),'utf8');
 let closed=0,gotos=0;const mockedProcess={env:{},exitCode:0},reported=[];
 const page={on(){},async goto(){gotos++},locator(){return {async innerText(){return 'intentional failed assertion'}}}};
 const context={async route(){},async newPage(){return page}};
 const browser={async newContext(){return context},async close(){closed++}};
 const mockRequire=id=>id==='playwright'?{chromium:{async launch(){return browser}}}:require(id);
 await vm.runInNewContext(smoke,{require:mockRequire,__dirname,process:mockedProcess,console:{error:e=>reported.push(e),log(){}}});
 assert.equal(closed,1,'Browser must close after an assertion fails');
 assert.equal(mockedProcess.exitCode,1);assert.equal(reported.length,1);
 assert.equal(gotos,1,'Cleanup check must reach the page assertion');
 assert.equal(reported[0].actual,'intentional failed assertion');
}
assertBrowserCleanup().then(()=>console.log('PASS: replay, selection, branch assumptions, custom moves, institution coverage, constraints, reset; 5,400 exhaustive model cases; standalone resource/storage guard; mocked browser cleanup on failure.'))
 .catch(e=>{console.error(e);process.exitCode=1});
