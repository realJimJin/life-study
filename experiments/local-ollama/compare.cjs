'use strict';
const {observeStart,transitionFromStart,baseline,validateChoice,validateLatent,ownData,enumOf}=require('./world.cjs');
const {chooseTrusted,validateConsent,MODELS}=require('./ollama.cjs');
const STATUSES=Object.freeze(['not_opted_in','local_only_not_confirmed','busy','timeout','model_not_installed_or_mismatch','invalid_request','transport_error','invalid_response','ok']);
function validatedResult(raw,start,consent){
 const ok=raw.status==='ok';
 const r=ownData(raw,ok?['status','provenance','choice','rationaleIsSelfReport']:['status','provenance','rationaleIsSelfReport'],'invalid_result');
 enumOf(r.status,STATUSES,'invalid_result');
 const p=ownData(r.provenance,['providerCode','modelCode','modelDigest','preflightPassed','requestAttempted','modelResponseValidated','modelUsed'],'invalid_result');
 enumOf(p.providerCode,['transport_fixture','ollama_loopback'],'invalid_result');enumOf(p.modelCode,MODELS,'invalid_result');
 if(typeof p.modelDigest!=='string'||!/^[a-f0-9]{64}$/.test(p.modelDigest)||!/[1-9a-f]/.test(p.modelDigest))throw new Error('invalid_result');
 for(const key of ['preflightPassed','requestAttempted','modelResponseValidated','modelUsed'])if(typeof p[key]!=='boolean')throw new Error('invalid_result');
 if(p.modelUsed!==(p.providerCode==='ollama_loopback'&&ok)||p.modelResponseValidated!==p.modelUsed||r.rationaleIsSelfReport!==true||
   (ok&&(!p.preflightPassed||!p.requestAttempted||!consent.allowLocalModel||!consent.cloudDisabledConfirmed))||
   (p.requestAttempted&&!p.preflightPassed)||
   ((!consent.allowLocalModel||!consent.cloudDisabledConfirmed)&&(p.requestAttempted||p.preflightPassed)))throw new Error('invalid_result');
 const choice=ok?validateChoice(r.choice,start):null;
 const provenance=Object.freeze({providerCode:p.providerCode,modelCode:p.modelCode,modelDigest:p.modelDigest,preflightPassed:p.preflightPassed,
 requestAttempted:p.requestAttempted,modelResponseValidated:p.modelResponseValidated,modelUsed:p.modelUsed});
 return Object.freeze({status:r.status,provenance,rationaleIsSelfReport:true,...(choice?{choice}:{})});
}
async function compare(adapter,rawStart,rawLatent,rawConsent){
 const start=observeStart(rawStart),latent=validateLatent(rawLatent),consent=validateConsent(rawConsent);
 const deterministic=baseline(start);
 const base=Object.freeze({choice:deterministic,outcome:transitionFromStart(start,deterministic.actionCode,latent)});
 const selected=validatedResult(await chooseTrusted(adapter,start,consent),start,consent);
 const output=Object.freeze({status:selected.status,provenance:selected.provenance,rationaleIsSelfReport:true,...(selected.choice?{choice:selected.choice,outcome:transitionFromStart(start,selected.choice.actionCode,latent)}:{})});
 return Object.freeze({fictional:true,deterministic:base,adapter:output});
}
module.exports={compare};
