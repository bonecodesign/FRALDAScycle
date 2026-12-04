import test from 'node:test';
import assert from 'node:assert/strict';
import {isSafeAccount} from '../tools/fc530-seller-readonly-verify.mjs';
test('FC530 accepts a non-empty authenticated Sandbox JSON response without reading fields',()=>assert.equal(isSafeAccount({status:'ok'}),true));
test('FC530 rejects empty or non-object responses',()=>{
  assert.equal(isSafeAccount({}),false);
  assert.equal(isSafeAccount(null),false);
  assert.equal(isSafeAccount([]),false);
});
