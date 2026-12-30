'use strict';
// Deliberately a scripted fixture. No real model, network, credentials or collector.
const {Runner}=require('./runner.cjs');
const {createFixtureAdapter}=require('../local-ollama/ollama.cjs');
const config={model:'llama3.2:3b',expectedDigest:'a'.repeat(64),timeoutMs:1000};
const installed=JSON.stringify({models:[{name:config.model,model:config.model,digest:config.expectedDigest,size:123}]});
const output=JSON.stringify({model:config.model,done:true,done_reason:'stop',message:{role:'assistant',content:JSON.stringify({actionCode:'accept_all',rationaleCode:'coverage_priority'})}});
async function main(){
 const adapter=createFixtureAdapter(config,async path=>{
  if(path==='/api/tags')return installed;
  if(path==='/api/chat')return output;
  throw new Error('unexpected_fixture_route');
 });
 const runner=new Runner(adapter);
 try{
  const start={schemaVersion:1,synthetic:true,observation:{requests:4,available:1,hoursPerRequest:2},institution:'rotation'};
  const comparison=await runner.run(start,'pushback',{allowLocalModel:true,cloudDisabledConfirmed:true});
  const trace=await runner.export();
  if(comparison.adapter.modelUsed!==false||trace.spans.length!==6)throw new Error('fixture_verification_failed');
  console.log(JSON.stringify({demo:'scripted_fixture_only',comparison,trace},null,2));
 }finally{await runner.close()}
}
main().catch(()=>{console.error('fixture_demo_failed');process.exitCode=1});
