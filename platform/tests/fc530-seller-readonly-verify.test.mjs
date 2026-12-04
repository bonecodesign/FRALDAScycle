import test from 'node:test';
import assert from 'node:assert/strict';
import {isSafeAccount} from '../tools/fc530-seller-readonly-verify.mjs';
test('FC530 accepts an authenticated seller account response with a non-empty opaque id',()=>assert.equal(isSafeAccount({id:'acc_sandbox'}),true));
test('FC530 rejects missing or empty account identifiers',()=>{
  assert.equal(isSafeAccount({}),false);
  assert.equal(isSafeAccount({id:''}),false);
});
