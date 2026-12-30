'use strict';
const { LocalAudit, SCHEMA }=require('./audit.cjs');
(async()=>{
 const audit=new LocalAudit();
 const initial={scenario:SCHEMA,freeDays:1,requestCount:4,hoursPerRequest:2,institution:'rotation',reaction:'resistant'};
 audit.replay(initial);
 audit.replay({...initial,action:'accept_all'});
 // Explicit demo invocation prints fictional trace data locally.
 console.log(JSON.stringify(await audit.export(),null,2));
 await audit.close();
})().catch(error=>{console.error('Demo failed:',error.code||'internal_error');process.exitCode=1});
