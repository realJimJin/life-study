'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {moves,institutions,validate,observation,transition}=require('./world.cjs');
const fixture=(id,patch={})=>({schemaVersion:1,id,synthetic:true,observation:{requests:4,available:1,hoursPerRequest:2},environment:{institution:'none',reply:'respectful'},move:'B',...patch});
const cases=[
 [fixture('synthetic-reference'),{promised:1,delivered:1,backup:0,unmet:3,timePromised:2,timeDelivered:2,overcommit:0,availableRemaining:0,reply:'respectful'}],
 [fixture('synthetic-rotation',{environment:{institution:'rotation',reply:'respectful'}}),{promised:1,delivered:1,backup:2,unmet:1,timePromised:2,timeDelivered:2,overcommit:0,availableRemaining:0,reply:'respectful'}],
 [fixture('synthetic-paid',{environment:{institution:'paid',reply:'respectful'}}),{promised:1,delivered:1,backup:3,unmet:0,timePromised:2,timeDelivered:2,overcommit:0,availableRemaining:0,reply:'respectful'}],
 [fixture('synthetic-commit-all',{move:'A'}),{promised:4,delivered:1,backup:0,unmet:3,timePromised:8,timeDelivered:2,overcommit:3,availableRemaining:0,reply:'respectful'}],
 [fixture('synthetic-pushback',{environment:{institution:'none',reply:'pushback'}}),{promised:1,delivered:1,backup:0,unmet:3,timePromised:2,timeDelivered:2,overcommit:0,availableRemaining:0,reply:'pushback'}],
 [fixture('synthetic-zero',{observation:{requests:4,available:0,hoursPerRequest:2}}),{promised:0,delivered:0,backup:0,unmet:4,timePromised:0,timeDelivered:0,overcommit:0,availableRemaining:0,reply:'respectful'}],
 [fixture('synthetic-decline',{move:'C'}),{promised:0,delivered:0,backup:0,unmet:4,timePromised:0,timeDelivered:0,overcommit:0,availableRemaining:1,reply:'respectful'}],
 [fixture('synthetic-zero-commit-all',{observation:{requests:4,available:0,hoursPerRequest:2},move:'A'}),{promised:4,delivered:0,backup:0,unmet:4,timePromised:8,timeDelivered:0,overcommit:4,availableRemaining:0,reply:'respectful'}]
];
test('eight independent literal fixtures',()=>{for(const [i,e] of cases)assert.deepEqual(transition(i),e)});
test('5,400 exhaustive outcomes, conservation and latent response isolation',()=>{
 let checks=0;
 for(let requests=1;requests<=5;requests++)for(let available=0;available<=5;available++)for(let hoursPerRequest=1;hoursPerRequest<=10;hoursPerRequest++)for(const move of Object.keys(moves))for(const institution of Object.keys(institutions)){
  const x=fixture('synthetic-matrix',{observation:{requests,available,hoursPerRequest},move,environment:{institution,reply:'respectful'}});
  const o=transition(x);assert.equal(o.delivered+o.backup+o.unmet,requests);assert(o.delivered<=available);assert(o.delivered<=o.promised);assert.equal(o.timeDelivered,o.delivered*hoursPerRequest);assert.equal(o.timePromised,o.promised*hoursPerRequest);assert.equal(o.promised,o.delivered+o.overcommit);assert.equal(o.availableRemaining,available-o.delivered);assert(o.backup<=institutions[institution]);assert(o.unmet>=0);
  const alternate={...x,environment:{institution,reply:'pushback'}};
  const {reply,...metrics}=o;const {reply:other,...metrics2}=transition(alternate);assert.deepEqual(metrics,metrics2);assert.notEqual(reply,other);
  assert.deepEqual(observation(x),observation(alternate));assert(!Object.hasOwn(observation(x),'reply'));assert.deepEqual(transition(x),o);checks+=2;
 }
 assert.equal(checks,5400);
});
test('invalid, untrusted inputs and getters rejected without executing',()=>{
 const base=cases[0][0];let invoked=false;const withGetter={...base};Object.defineProperty(withGetter,'id',{enumerable:true,get(){invoked=true;return 'synthetic-one'}});
 const hidden={...base};Object.defineProperty(hidden,'extra',{value:'secret',enumerable:false});
 for(const v of [{...base,name:'private'},{...base,synthetic:false},{...base,move:'X'},{...base,observation:{requests:4,available:-1,hoursPerRequest:2}},{...base,environment:{institution:'rotation',reply:'likely'}},withGetter,hidden,{...base,[Symbol('unknown')]:1},new Proxy(base,{get(){invoked=true;return null}})])assert.throws(()=>validate(v));
 assert.equal(invoked,false);
});

const {validateStart,validateBranch,startFromFixture,observeStart,transitionFromStart}=require('./world.cjs');
test('start envelope excludes selected move and latent reply at input boundary',()=>{
  const start=startFromFixture(cases[0][0]);
  assert.deepEqual(start,{schemaVersion:1,synthetic:true,observation:{requests:4,available:1,hoursPerRequest:2},institution:'none'});
  assert.deepEqual(observeStart(start),{requests:4,available:1,hoursPerRequest:2,institution:'none',legalMoves:['A','B','C']});
  assert.throws(()=>observeStart({...start,move:'B'}));assert.throws(()=>observeStart({...start,reply:'respectful'}));
  assert.throws(()=>observeStart(cases[0][0]));
  assert.throws(()=>transitionFromStart(start,{move:'B'}));
  assert.throws(()=>transitionFromStart(start,{move:'B',reply:'respectful',extra:1}));
  for(const [i,e] of cases){
    assert.deepEqual(transitionFromStart(startFromFixture(i),{move:i.move,reply:i.environment.reply}),e);
  }
  for(const move of Object.keys(moves))for(const reply of ['respectful','pushback']){
    const x=fixture('synthetic-isolation',{move,environment:{institution:'none',reply}});
    assert.deepEqual(startFromFixture(x),start);
    assert.deepEqual(observation(x),observeStart(start));
  }
});
test('validation errors never include attacker-controlled keys or values',()=>{
  const s=startFromFixture(cases[0][0]);const x=cases[0][0];
  const secret='SYNTHETIC_PRIVATE_SENTINEL';let invoked=false;
  const getter={...s};Object.defineProperty(getter,'observation',{enumerable:true,get(){invoked=true;throw new Error(secret)}});
  const validators=[
    ()=>validate({...x,[secret]:secret}),()=>validate({...x,schemaVersion:secret}),
    ()=>validate({...x,observation:{...x.observation,requests:secret}}),
    ()=>observeStart({...s,[secret]:secret}),()=>observeStart(getter),
    ()=>observeStart({...s,observation:Proxy.revocable(s.observation,{}).proxy}),
    ()=>validateBranch({move:secret,reply:secret}),
    ()=>transitionFromStart(s,{move:'B',reply:secret})
  ];
  for(const invoke of validators)assert.throws(invoke,e=>{
    assert.equal(e.name,'Error');assert.equal(e.code,'ERR_WORLD_INPUT');assert.equal(e.message,'Invalid fictional world input');
    assert(!String(e).includes(secret));assert(!e.stack.includes(secret));assert(!JSON.stringify(e).includes(secret));
    return true;
  });
  assert.equal(invoked,false);
});
