import test from 'node:test';
import assert from 'node:assert/strict';
import {isSafeAccount} from '../tools/fc530-seller-readonly-verify.mjs';
test('FC530 accepts a minimally-shaped seller account response',()=>assert.equal(isSafeAccount({id:'acc_sandbox',name:'FraldaCycle Sandbox Seller'}),true));
test('FC530 rejects incomplete seller account responses',()=>assert.equal(isSafeAccount({id:'acc_sandbox'}),false));
