import test from 'node:test';
import assert from 'node:assert/strict';
import {isSafeBody} from '../tools/fc530-sandbox-create.mjs';
test('FC530 creates only a read-only account-info seller key',()=>assert.equal(isSafeBody({email:'fraldacycle.fc530.seller.r2@example.com',accessTokenConfig:{permissions:[{name:'ACCOUNT_INFO',scope:'READ'}]}}),true));
test('FC530 rejects broader seller key configurations',()=>assert.equal(isSafeBody({email:'fraldacycle.fc530.seller.r2@example.com',accessTokenConfig:{permissions:[{name:'PAYMENT',scope:'READ_WRITE'}]}}),false));
