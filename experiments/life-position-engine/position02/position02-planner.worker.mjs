import {candidateLines} from './position-02.mjs';
self.onmessage=({data})=>{const {id,state,options}=data;try{self.postMessage({id,result:candidateLines(state,options)});}catch(error){self.postMessage({id,error:error instanceof Error?error.message:'Search failed.'});}};
