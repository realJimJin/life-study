'use strict';
const {Study,SCHEMA,PROVENANCE}=require('./adapter.cjs');
(async()=>{
  const study=new Study({providerCode:PROVENANCE.providerCode,modelCode:PROVENANCE.modelCode,timeoutMs:100,
    decide:async()=>({actionCode:'accept_all',rationaleCode:'coverage_priority'})});
  const c={scenario:SCHEMA,freeDays:1,requestCount:4,hoursPerRequest:2,institution:'rotation',reaction:'resistant'};
  console.log(JSON.stringify(await study.compare(c,{allowAdapter:true}),null,2));
})();
