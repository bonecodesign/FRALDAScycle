export const ACCOUNT_CLOSURE_RETENTION_VERSION = "FC-CLOSURE-RETENTION-1";

function count(value) {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error("invalid_account_closure_inventory");
  return value;
}

function freezeRetentionPlan(plan) {
  for (const category of plan.categories) Object.freeze(category);
  Object.freeze(plan.categories);
  Object.freeze(plan.approvedGeneralRules);
  return Object.freeze(plan);
}

export function buildAccountClosureRetentionPlan(inventory) {
  const classified = inventory?.classificationVersion === "FC-CLOSURE-INVENTORY-2";
  if (inventory?.classification !== "awaiting_legal_review" ||
      (Object.hasOwn(inventory, "classificationVersion") && !classified) ||
      ((classified || Object.hasOwn(inventory, "automaticErasureAllowed")) && inventory.automaticErasureAllowed !== false)) {
    throw new Error("invalid_account_closure_inventory");
  }
  // The inventory counts all hold records, including rejected or expired ones.
  // Only the repository's separate obligations check determines active holds.
  const contentReview = classified ? Object.freeze({
    retentionRecords: count(inventory.marketplaceContent?.retentionRecords),
    holdRecords: count(inventory.marketplaceContent?.holds),
  }) : undefined;
  return freezeRetentionPlan({
    version: ACCOUNT_CLOSURE_RETENTION_VERSION,
    ...(classified ? { contentReview } : {}),
    policyStatus: "pending_professional_review",
    internalDirectiveStatus: "provisionally_approved",
    internalDirectiveReference: "https://github.com/bonecodesign/FRALDAScycle/issues/339#issuecomment-8305356756",
    // Only these durations have provisional approval. Event anchors remain to be validated.
    provisionalRetention: Object.freeze({ technicalLogsDays: 30, fullIpDays: 7, marketingEventsDays: 30, navigationDays: 90, financialYears: 5 }),
    unresolvedCategories: Object.freeze(["adult_account", "addresses", "support_tickets", "transactions", "provider_records"]),
    legacyDurationsAreExecutionAuthority: false,
    executionAllowed: false,
    automaticErasureAllowed: false,
    categories: [
      { category: "sessions", records: count(inventory.identityAndAccess?.sessions), action: "erase_after_approval", retentionDays: 0 },
      { category: "addresses", records: count(inventory.identityAndAccess?.addresses), action: "erase_after_approval", retentionDays: 0 },
      { category: "child_profiles", records: count(inventory.family?.childProfiles), action: "separate_child_policy", operationalErasure: "immediate_after_approval", backupExpiryDays: 30 },
      { category: "terms_acceptances", records: count(inventory.consents?.termsAcceptances), action: "retain_then_erase", retentionDays: 1825 },
      { category: "marketing_events", records: count(inventory.consents?.marketingEvents), action: "retain_then_erase", retentionDays: 30 },
      { category: "transactions", records: count(inventory.legalAndFinancial?.transactions), action: "retain_then_anonymize", retentionDays: 1825 },
      { category: "support_tickets", records: count(inventory.legalAndFinancial?.supportTickets), action: "classify_before_execution", commonRetentionDays: 365, financialOrLegalRetentionDays: 1825 },
      { category: "listings", records: count(inventory.marketplaceContent?.listings), action: "erase_after_holds_and_approval", retentionDays: 0 },
      { category: "listing_media", records: count(inventory.marketplaceContent?.media), action: "purge_storage_after_holds_and_approval", backupExpiryDays: 30 }
    ],
    approvedGeneralRules: {
      securityEventsRetentionDays: 365,
      navigationRetentionDays: 90,
      technicalLogsRetentionDays: 30,
      fullIpRetentionDays: 7,
      anonymousStatisticsMayRemain: true
    },
    externalDeletionReceiptsRequired: true
  });
}
