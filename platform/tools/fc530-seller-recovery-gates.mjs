// FC530: inert recovery decision contract; no network, keys, IDs or runtime integration.
const result=(next,reason)=>Object.freeze({next,reason,createAllowed:false,financialTransitionAllowed:false});
const yes=(obj,fields)=>fields.every(k=>obj[k]===true);
export function sellerRecoveryDecision(e={}){
 if(!e||typeof e!=='object'||e.environment!=='sandbox')return result('stop','sandbox_required');
 if(!yes(e,['syntheticCustodyProven','parentApproved','nonBaasConfirmed','zeroRealCostConfirmed','syntheticIdentityApproved','rootMailboxAccessConfirmed','recoveryProcedureApproved']))return result('stop','preflight_incomplete');
 // An ambiguous POST result is never treated as absence, even after a zero-row lookup.
 if(e.inventory==='multiple'||e.inventory==='unknown'||!['none','one'].includes(e.inventory))return result('stop','inventory_unproven');
 if(e.inventory==='none'){
  if(e.creationAttempted!==false)return result('reconcile_only','prior_attempt_not_excluded');
  if(e.targetSecretAbsent!==true||e.writerReady!==true)return result('stop','custody_not_ready');
  return result('review_candidate','single_creation_requires_separate_approved_runner');
 }
 if(e.identityMatches!==true)return result('stop','seller_identity_unproven');
 if(e.secretState==='verified'&&e.sellerAuthVerified===true&&e.oldKeyRiskResolved===true)return result('review_split','seller_custody_verified');
 if(e.secretState==='unknown'||e.secretState==='present_unverified'||e.secretState==='verified')return result('verify_existing_only','do_not_overwrite_or_rotate_blindly');
 if(e.secretState!=='absent')return result('stop','secret_state_unproven');
 // Recovery of a missing one-time value is replacement, not retrieval.
 return result('recover_via_authorized_panel','no_new_subaccount_no_whitelist_change');
}
