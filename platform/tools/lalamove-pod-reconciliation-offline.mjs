// Offline evaluation of a provider snapshot. No webhook authentication, HTTP
// receiver, image download, persistence, or financial side effects here.
// Caller must retrieve the snapshot with authenticated GET and serialize updates
// before persisting. All output is sanitized; never echo proof URLs or contacts.
const id=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const statuses=new Set(['ASSIGNING_DRIVER','ON_GOING','PICKED_UP','COMPLETED','CANCELED','REJECTED','EXPIRED']);
const terminal=new Set(['COMPLETED','CANCELED','REJECTED','EXPIRED']);
const rank={ASSIGNING_DRIVER:0,ON_GOING:1,PICKED_UP:2,COMPLETED:3};
const timestamp=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(v)?Date.parse(v):NaN;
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
    snapshot.stops.some(s=>!id(s?.stopId))||new Set(snapshot.stops.map(s=>s.stopId)).size!==2)
   return result('manual_review');
 const stop=snapshot.stops[1];
 if(stop.stopId!==binding.recipientStopId)return result('manual_review');
 if(current!=='COMPLETED')return result('status_observed',{providerStatus:current,proofCandidate:false});
 const pod=stop.POD;
 let url;
 try{url=new URL(pod?.image);}catch{return result('proof_pending',{providerStatus:current,proofCandidate:false});}
 const deliveredAt=timestamp(pod?.deliveredAt);
 if(!['DELIVERED','SIGNED'].includes(pod?.status)||url.protocol!=='https:'||url.username||url.password||
    !Number.isFinite(deliveredAt)||deliveredAt>now)
   return result('proof_pending',{providerStatus:current,proofCandidate:false});
 // Metadata only; image content and provenance have not been verified.
 return result('proof_metadata_observed',{providerStatus:current,proofCandidate:true});
}
