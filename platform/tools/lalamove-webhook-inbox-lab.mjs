import {verifyLalamoveSandboxWebhook} from './lalamove-sandbox-webhook-verifier.mjs';
const id=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const result=(decision,extra={})=>({decision,...extra,shipmentMutationAllowed:false,financialReleaseAllowed:false});

// Offline integration. No HTTP server, hosted config or network calls.
// A digest of authenticated data is the deduplication key; unsigned eventId,
// eventType and eventVersion never authorize anything. Never persist raw bodies.
export async function ingestLalamoveSandboxWebhook({db,rawBody,key,secret,path,now}={}){
 if(typeof db?.query!=='function')return result('storage_unavailable',{retry:true});
 if(!Buffer.isBuffer(rawBody))return result('authentication_rejected',{retry:false});
 const body=Buffer.from(rawBody);
 const proof=verifyLalamoveSandboxWebhook({rawBody:body,key,secret,path,now});
 if(!proof.ok)return result('authentication_rejected',{retry:false});
 const orderId=JSON.parse(body.toString('utf8'))?.data?.order?.orderId;
 if(!id(orderId))return result('unsupported_signed_data',{retry:false});
 try{
  const params=[proof.signedDataDigest,proof.rawBodyDigest,orderId];
  const insert=await db.query(`INSERT INTO fc_lalamove_sandbox_private.webhook_inbox(signed_digest,raw_digest,order_id)
    SELECT $1,$2,order_id FROM fc_lalamove_sandbox_private.bound_order WHERE order_id=$3
    ON CONFLICT DO NOTHING RETURNING signed_digest`,params);
  if(insert.rowCount===1)return result('reconciliation_required',{retry:false});
  const prior=(await db.query(`SELECT raw_digest,order_id FROM fc_lalamove_sandbox_private.webhook_inbox
    WHERE signed_digest=$1`,[proof.signedDataDigest])).rows[0];
  if(!prior)return result('order_not_bound',{retry:true});
  if(prior.order_id!==orderId)return result('integrity_review',{retry:false});
  return result(prior.raw_digest===proof.rawBodyDigest?'duplicate':'unsigned_envelope_changed',{retry:false});
 }catch{return result('storage_unavailable',{retry:true});}
}
