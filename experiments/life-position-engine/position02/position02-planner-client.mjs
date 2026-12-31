const cancelled=()=>Object.assign(new Error('Search superseded.'),{name:'AbortError'});
export function createPlanner(makeWorker=()=>new Worker(new URL('./position02-planner.worker.mjs',import.meta.url),{type:'module'})){
 let serial=0,active=null;
 function finish(entry,error,result){if(active!==entry)return;active=null;entry.worker.terminate();if(error)entry.reject(error);else entry.resolve(result);}
 function cancel(){if(active)finish(active,cancelled());}
 function request(state,options){cancel();const id=++serial;return new Promise((resolve,reject)=>{
 let worker;try{worker=makeWorker();}catch{reject(new Error('Background search is unavailable. Open this page from a local web server in a browser with Web Workers.'));return;}
 const entry={id,worker,resolve,reject};active=entry;
 worker.onmessage=({data})=>{if(active!==entry||data?.id!==id)return;if(typeof data.error==='string')finish(entry,new Error(data.error));else if(!data.result||!Array.isArray(data.result.lines))finish(entry,new Error('Background search returned an invalid result.'));else finish(entry,null,data.result);};
 worker.onerror=e=>{e.preventDefault?.();finish(entry,new Error('Background search failed to start or finish. Try recalculating.'));};
 worker.onmessageerror=()=>finish(entry,new Error('Background search could not return its result.'));
 try{worker.postMessage({id,state,options});}catch{finish(entry,new Error('Background search could not receive the position.'));}
 });}
 return {request,cancel};
}
