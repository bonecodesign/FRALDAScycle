import assert from 'node:assert/strict';
import test from 'node:test';
import {externalMarketingDeliveryPayload,FAMILY_MARKETING_NOTICE_VERSION} from '../packages/contracts/marketing-dispatch-policy.js';
const base={consent:{enabled:true,noticeVersion:FAMILY_MARKETING_NOTICE_VERSION},campaignId:'synthetic-campaign',channel:'email',recipient:'adult@example.test',templateId:'synthetic-template'};
const payload=metadata=>externalMarketingDeliveryPayload({...base,metadata});
const invalid=error=>error.code==='invalid_marketing_delivery';

test('nested metadata is detached and immutable after validation',()=>{
 const source={details:{tags:['general']}};
 const result=payload(source);
 source.details.birthDate='synthetic-forbidden';
 source.details.tags.push('extra');
 assert.deepEqual(result.metadata,{details:{tags:['general']}});
 assert.ok(Object.isFrozen(result.metadata.details));
 assert.ok(Object.isFrozen(result.metadata.details.tags));
});

test('serialization hooks and accessors cannot bypass the key check',()=>{
 let accessed=0;
 const getter={get detail(){accessed++;return 'synthetic';}};
 for(const metadata of [{detail:{toJSON(){return {birthDate:'synthetic-forbidden'};}}},getter]){
  assert.throws(()=>payload(metadata),invalid);
 }
 assert.equal(accessed,0);
});

test('reject non-JSON metadata and array overrides',()=>{
 const array=['general']; array.toJSON=()=>({birthDate:'synthetic-forbidden'});
 for(const metadata of [{value:undefined},{value:1n},{value:Infinity},{value:()=>1},{value:Symbol('x')},{array}, {array:new Array(1)}])assert.throws(()=>payload(metadata),invalid);
});

test('ordinary nested JSON and shared input remain supported; aliases and cycles fail',()=>{
 const shared={locale:'pt-BR',enabled:true,amount:1,empty:null};
 const metadata={first:shared,second:shared,tags:['general']};
 assert.deepEqual(payload(metadata).metadata,metadata);
 assert.throws(()=>payload({nested:[{date_of_birth:'synthetic-forbidden'}]}),error=>error.code==='child_profile_data_forbidden_in_marketing_delivery');
 const cycle={};cycle.self=cycle;
 assert.throws(()=>payload(cycle),invalid);
});
