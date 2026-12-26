import assert from "node:assert/strict";
import test from "node:test";
import { buildAccountClosureRetentionPlan } from "../packages/contracts/account-closure-retention.js";

const inventory = { classification: "awaiting_legal_review", identityAndAccess: { sessions: 2, addresses: 1 }, family: { childProfiles: 1 }, consents: { termsAcceptances: 3, marketingEvents: 4 }, legalAndFinancial: { transactions: 5, supportTickets: 6 }, marketplaceContent: { listings: 2, media: 3 } };

test("retention plan applies approved periods without authorizing erasure", () => {
  const plan = buildAccountClosureRetentionPlan(inventory);
  assert.equal(plan.version, "FC-CLOSURE-RETENTION-1");
  assert.equal(plan.executionAllowed, false);
  assert.equal(plan.automaticErasureAllowed, false);
  assert.equal(plan.categories.find((item) => item.category === "transactions").retentionDays, 1825);
  assert.equal(plan.categories.find((item) => item.category === "support_tickets").commonRetentionDays, 365);
  assert.equal(plan.categories.find((item) => item.category === "child_profiles").backupExpiryDays, 30);
  assert.equal(plan.approvedGeneralRules.fullIpRetentionDays, 7);
  assert.equal(plan.externalDeletionReceiptsRequired, true);
});

test("retention plan rejects incomplete, negative or unreviewed inventories", () => {
  assert.throws(() => buildAccountClosureRetentionPlan({ ...inventory, classification: "approved" }), /invalid_account_closure_inventory/);
  assert.throws(() => buildAccountClosureRetentionPlan({ ...inventory, legalAndFinancial: { transactions: -1, supportTickets: 0 } }), /invalid_account_closure_inventory/);
  assert.throws(() => buildAccountClosureRetentionPlan({ ...inventory, consents: {} }), /invalid_account_closure_inventory/);
});

test("retention plan is deeply immutable for categories and approved general rules", () => {
  const plan = buildAccountClosureRetentionPlan(inventory);
  const transactions = plan.categories.find((item) => item.category === "transactions");
  assert.equal(Object.isFrozen(plan), true);
  assert.equal(Object.isFrozen(plan.categories), true);
  assert.equal(Object.isFrozen(transactions), true);
  assert.equal(Object.isFrozen(plan.approvedGeneralRules), true);
  assert.throws(() => { transactions.retentionDays = 0; }, TypeError);
  assert.throws(() => { plan.categories.pop(); }, TypeError);
  assert.throws(() => { plan.approvedGeneralRules.fullIpRetentionDays = 365; }, TypeError);
  assert.equal(transactions.retentionDays, 1825);
  assert.equal(plan.approvedGeneralRules.fullIpRetentionDays, 7);
  assert.equal(plan.executionAllowed, false);
});

const classifiedInventory = () => ({
  ...inventory, classificationVersion: "FC-CLOSURE-INVENTORY-2", automaticErasureAllowed: false,
  marketplaceContent: {...inventory.marketplaceContent, retentionRecords: 4, holds: 2},
});

test("a classified closure plan preserves aggregate hold history for review, without authorizing erasure", () => {
  const plan=buildAccountClosureRetentionPlan(classifiedInventory());
  assert.deepEqual(plan.contentReview,{retentionRecords:4,holdRecords:2});
  assert.ok(Object.isFrozen(plan.contentReview));
  assert.equal(plan.executionAllowed,false);
  assert.equal(plan.automaticErasureAllowed,false);
  assert.equal(plan.categories.find(item=>item.category==="child_profiles").action,"separate_child_policy");
  assert.equal(buildAccountClosureRetentionPlan(inventory).contentReview,undefined);
});

test("unknown inventory versions, erasure claims and missing hold counts cannot enter a closure plan",()=>{
  for(const mutate of [
    data=>{data.automaticErasureAllowed=true;},
    data=>{data.classificationVersion="unknown";},
    data=>{delete data.marketplaceContent.holds;},
    data=>{data.marketplaceContent.retentionRecords=-1;},
  ]){
    const data=classifiedInventory();mutate(data);
    assert.throws(()=>buildAccountClosureRetentionPlan(data),/invalid_account_closure_inventory/);
  }
});
