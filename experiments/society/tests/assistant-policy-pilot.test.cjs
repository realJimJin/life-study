'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {readFileSync}=require('node:fs');
const {World,baseline,replay}=require('../engine.cjs');
const pilot=require('../assistant-policy-pilot.json');
const sha=x=>createHash('sha256').update(x).digest('hex');
const jsonSha=x=>sha(JSON.stringify(x));
test('recorded assistant-policy choices reproduce both trajectories on pinned fictional engine',()=>{
  assert.equal(sha(readFileSync(require.resolve('../engine.cjs'))),pilot.engineSha256);
  assert.equal(pilot.schemaVersion,1);
  assert.equal(pilot.provenance.policyTurns,30);
  assert.equal(pilot.provenance.providerModelIdentifier,null);
  assert.equal(pilot.provenance.externalModelApiUsed,false);
  assert.equal(pilot.provenance.realWorldOutcome,false);
  assert.equal(pilot.actions.length,30);
  const world=new World(pilot.configuration),seen=[];
  for(const action of pilot.actions){const obs=world.observe();seen.push(obs);assert.ok(obs.legalActions.includes(action));world.step(action)}
  const actual=world.report();
  assert.deepEqual(actual,replay(pilot.configuration,pilot.actions));
  assert.deepEqual(actual.metrics,pilot.metrics);
  assert.equal(jsonSha(actual),pilot.hashes.actualReport);
  assert.equal(jsonSha(seen),pilot.hashes.observations);
  assert.equal(jsonSha(pilot.actions),pilot.hashes.actions);
  const baselineWorld=new World(pilot.configuration),choices=[];
  for(let i=0;i<30;i++){const action=baseline(baselineWorld.observe());choices.push(action);baselineWorld.step(action)}
  const comparison=baselineWorld.report();
  assert.deepEqual(choices,pilot.baselineActions);
  assert.deepEqual(comparison.metrics,pilot.baselineMetrics);
  assert.equal(jsonSha(comparison),pilot.hashes.baselineReport);
  const events=actual.history.map(h=>h.exogenous);
  assert.deepEqual(events,comparison.history.map(h=>h.exogenous));
  assert.equal(jsonSha(events),pilot.hashes.sharedExogenousEvents);
});
