import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from 'node:crypto';

// Candidate contract; no provider, environment variables, production activation
// or key provisioning. A trusted independent checkpoint is mandatory on replay.
const FORMAT='fc.child-deletion-journal.v1';
const MAGIC=Buffer.from('FCDEL01\n');
const MAX_BYTES=8*1024*1024;
const MAX_EVENTS=75_000;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SHA=/^[0-9a-f]{64}$/;
const SOURCE=/^[a-zA-Z0-9_-]{1,80}$/;
const fail=()=>new Error('CHILD_DELETION_JOURNAL_INVALID');
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const time=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const fields=(value,names)=>value!==null&&typeof value==='object'&&Object.getPrototypeOf(value)===Object.prototype&&Object.keys(value).sort().join(',')===[...names].sort().join(',');
const keyOk=key=>Buffer.isBuffer(key)&&key.length===32;

function canonical(journal){
  if(!fields(journal,['format','sourceId','backupSha256','coveredThrough','events'])||
     journal.format!==FORMAT||typeof journal.sourceId!=='string'||!SOURCE.test(journal.sourceId)||
     typeof journal.backupSha256!=='string'||!SHA.test(journal.backupSha256)||
     !time(journal.coveredThrough)||!Array.isArray(journal.events)||journal.events.length>MAX_EVENTS)throw fail();
  let previous='';
  const events=journal.events.map(event=>{
    if(!fields(event,['profileId','recordedAt'])||typeof event.profileId!=='string'||!UUID.test(event.profileId)||
       event.profileId<=previous||!time(event.recordedAt)||event.recordedAt>journal.coveredThrough)throw fail();
    previous=event.profileId;
    return {profileId:event.profileId,recordedAt:event.recordedAt};
  });
  return {format:FORMAT,sourceId:journal.sourceId,backupSha256:journal.backupSha256,coveredThrough:journal.coveredThrough,events};
}

export function sealChildDeletionJournal({sourceId,backupSha256,coveredThrough,events,key}){
  if(!keyOk(key))throw fail();
  const value=canonical({format:FORMAT,sourceId,backupSha256,coveredThrough,events});
  const plaintext=Buffer.from(JSON.stringify(value));
  if(plaintext.length>MAX_BYTES-36)throw fail();
  const nonce=randomBytes(12);
  const cipher=createCipheriv('aes-256-gcm',key,nonce,{authTagLength:16});
  cipher.setAAD(MAGIC);
  const ciphertext=Buffer.concat([cipher.update(plaintext),cipher.final()]);
  const artifact=Buffer.concat([MAGIC,nonce,cipher.getAuthTag(),ciphertext]);
  return {artifact,artifactSha256:digest(artifact)};
}

// The checkpoint must come through an independently authenticated, current
// channel. A checksum supplied by this same artifact is NOT a checkpoint.
// coveredThrough is a source snapshot time, not proof of no later deletions.
export function openChildDeletionJournal({artifact,key,checkpoint}){
  if(!Buffer.isBuffer(artifact)||artifact.length<=36||artifact.length>MAX_BYTES||!keyOk(key)||
     !fields(checkpoint,['sourceId','backupSha256','minimumCoverageAt','artifactSha256'])||
     typeof checkpoint.sourceId!=='string'||!SOURCE.test(checkpoint.sourceId)||
     typeof checkpoint.backupSha256!=='string'||!SHA.test(checkpoint.backupSha256)||
     typeof checkpoint.artifactSha256!=='string'||!SHA.test(checkpoint.artifactSha256)||
     !time(checkpoint.minimumCoverageAt)||!artifact.subarray(0,8).equals(MAGIC)||
     !timingSafeEqual(Buffer.from(digest(artifact),'hex'),Buffer.from(checkpoint.artifactSha256,'hex')))throw fail();
  try{
    const decipher=createDecipheriv('aes-256-gcm',key,artifact.subarray(8,20),{authTagLength:16});
    decipher.setAAD(MAGIC);
    decipher.setAuthTag(artifact.subarray(20,36));
    const plaintext=Buffer.concat([decipher.update(artifact.subarray(36)),decipher.final()]);
    const value=canonical(JSON.parse(plaintext.toString('utf8')));
    if(!Buffer.from(JSON.stringify(value)).equals(plaintext)||value.sourceId!==checkpoint.sourceId||
       value.backupSha256!==checkpoint.backupSha256||value.coveredThrough<checkpoint.minimumCoverageAt)throw fail();
    return Object.freeze({...value,events:Object.freeze(value.events.map(Object.freeze))});
  }catch{throw fail();}
}
