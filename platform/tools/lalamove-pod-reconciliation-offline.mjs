// Offline evaluation of a provider snapshot. No webhook authentication, HTTP
// receiver, image download, persistence, or financial side effects here.
// Caller must retrieve the snapshot with authenticated GET and serialize updates
// before persisting. All output is sanitized; never echo proof URLs or contacts.
const id=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const statuses=new Set(['ASSIGNING_DRIVER','ON_GOING','PICKED_UP','COMPLETED','CANCELED','REJECTED','EXPIRED']);
const terminal=new Set(['COMPLETED','CANCELED','REJECTED','EXPIRED']);
const rank={ASSIGNING_DRIVER:0,ON_GOING:1,PICKED_UP:2,COMPLETED:3};
function timestamp(value){
 const parts=typeof value==='string' && /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,3}))?Z$/.exec(value);
 if(!parts)return NaN;
 const ms=Date.parse(value);
 // Date.parse alone normalizes impossible dates and 24:00 to the next day.
 const utc=parts[1]+'.'+(parts[2]??'').padEnd(3,'0')+'Z';
 return Number.isFinite(ms)&&new Date(ms).toISOString()===utc?ms:NaN;
}
const result=(decision,extra={})=>({decision,...extra,recipientConfirmed:false,financialReleaseAllowed:false});
function validBinding(b){
 return id(b?.orderId)&&id(b?.quotationId)&&id(b?.recipientStopId);
}
export function evaluateLalamoveSnapshot({binding,previousStatus=null,snapshot,now=Date.now()}={}){
 if(!validBinding(binding)||!Number.isFinite(now)||!snapshot||snapshot.orderId!==binding.orderId||
    snapshot.quotationId!==binding.quotationId||!statuses.has(snapshot.status)||
    (previousStatus!==null&&!statuses.has(previousStatus)))return result('manual_review');
 const current=snapshot.status;
 if(previousStatus!==null&&previousStatus!==current&&
    (terminal.has(previousStatus)||(rank[previousStatus]!==undefined&&rank[current]!==undefined&&rank[current]<rank[previousStatus])))
   return result('manual_review');
 if(!Array.isArray(snapshot.stops)||snapshot.stops.length!==2||
    !id(snapshot.stops[0]?.stopId)||!id(snapshot.stops[1]?.stopId)||
    snapshot.stops[0].stopId===snapshot.stops[1].stopId)
   return result('manual_review');
 const stop=snapshot.stops[1];
 if(stop.stopId!==binding.recipientStopId)return result('manual_review');
 if(current!=='COMPLETED')return result('status_observed',{providerStatus:current,proofCandidate:false});
 const pod=stop.POD;
 let url;
 const image=pod?.image;
 if(typeof image!=='string'||!/^https:\/\/[^/\\\s]/i.test(image)||/[\s\\]/.test(image))
   return result('proof_pending',{providerStatus:current,proofCandidate:false});
 try{url=new URL(image);}catch{return result('proof_pending',{providerStatus:current,proofCandidate:false});}
 const deliveredAt=timestamp(pod?.deliveredAt);
 if(!['DELIVERED','SIGNED'].includes(pod?.status)||url.protocol!=='https:'||url.username||url.password||
    !Number.isFinite(deliveredAt)||deliveredAt>now)
   return result('proof_pending',{providerStatus:current,proofCandidate:false});
 // Metadata only; image content and provenance have not been verified.
 return result('proof_metadata_observed',{providerStatus:current,proofCandidate:true});
}
