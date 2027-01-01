import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash,randomBytes} from 'node:crypto';
import {sealChildDeletionJournal,openChildDeletionJournal} from '../packages/contracts/child-deletion-journal.js';

const first='11111111-1111-4111-8111-111111111111';
const second='22222222-2222-4222-8222-222222222222';
const recordedAt='2027-01-01T12:00:00.000Z';
const coveredThrough='2027-01-01T12:01:00.000Z';
const key=randomBytes(32);
const base={sourceId:'synthetic',backupSha256:'a'.repeat(64),coveredThrough,key,events:[{profileId:first,recordedAt},{profileId:second,recordedAt}]};
const makeCheckpoint=artifactSha256=>({sourceId:base.sourceId,backupSha256:base.backupSha256,minimumCoverageAt:coveredThrough,artifactSha256});

test('sealed journal is private and requires exact current independent checkpoint',()=>{
  const {artifact,artifactSha256}=sealChildDeletionJournal(base);
  const checkpoint=makeCheckpoint(artifactSha256);
  assert.equal(artifact.includes(Buffer.from(first)),false);
  assert.deepEqual(openChildDeletionJournal({artifact,key,checkpoint}).events,base.events);
  const newer=sealChildDeletionJournal(base);
  assert.notEqual(newer.artifactSha256,artifactSha256);
  assert.throws(()=>openChildDeletionJournal({artifact,key,checkpoint:makeCheckpoint(newer.artifactSha256)}),/INVALID/);
  assert.throws(()=>openChildDeletionJournal({artifact,key}),/INVALID/);
  for(const patch of [{sourceId:'other'},{backupSha256:'b'.repeat(64)},{minimumCoverageAt:'2027-01-01T12:02:00.000Z'}]){
    assert.throws(()=>openChildDeletionJournal({artifact,key,checkpoint:{...checkpoint,...patch}}),/INVALID/);
  }
  assert.throws(()=>openChildDeletionJournal({artifact,key:randomBytes(32),checkpoint}),/INVALID/);
  const tampered=Buffer.from(artifact);
  tampered[tampered.length-1]^=1;
  assert.throws(()=>openChildDeletionJournal({artifact:tampered,key,checkpoint}),/INVALID/);
  const tamperedDigest=createHash('sha256').update(tampered).digest('hex');
  assert.throws(()=>openChildDeletionJournal({artifact:tampered,key,checkpoint:makeCheckpoint(tamperedDigest)}),/INVALID/);
  assert.throws(()=>openChildDeletionJournal({artifact:artifact.subarray(0,36),key,checkpoint}),/INVALID/);
});

test('invalid, duplicate, extra, unsorted and future event data are rejected',()=>{
  for(const events of [[base.events[0],base.events[0]],[base.events[1],base.events[0]],
    [{...base.events[0],emoji:'synthetic'}],[{profileId:'bad',recordedAt}],
    [{profileId:first,recordedAt:'2027-01-01T12:02:00.000Z'}]]){
    assert.throws(()=>sealChildDeletionJournal({...base,events}),/INVALID/);
  }
  assert.throws(()=>sealChildDeletionJournal({...base,key:Buffer.alloc(31)}),/INVALID/);
  const empty=sealChildDeletionJournal({...base,events:[]});
  assert.deepEqual(openChildDeletionJournal({artifact:empty.artifact,key,checkpoint:makeCheckpoint(empty.artifactSha256)}).events,[]);
});
