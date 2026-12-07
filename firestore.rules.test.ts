// Security rules verification spec for Dirty Dozen adversarial payloads
// Evaluated against DRAFT_firestore.rules and firestore.rules

export const DIRTY_DOZEN_ASSERTIONS = [
  { name: 'Ghost field shadow write on user profile', path: 'users/u1', expected: 'PERMISSION_DENIED' },
  { name: 'Self-role escalation to admin', path: 'users/u1', expected: 'PERMISSION_DENIED' },
  { name: 'Self-verification spoof', path: 'users/u1', expected: 'PERMISSION_DENIED' },
  { name: 'Cross-user PII read on private info', path: 'users/u1/private/info', expected: 'PERMISSION_DENIED' },
  { name: 'Forged listing ownerUid', path: 'listings/l1', expected: 'PERMISSION_DENIED' },
  { name: 'Unverified email write', path: 'listings/l1', expected: 'PERMISSION_DENIED' },
  { name: 'ID poisoning with invalid characters', path: 'listings/bad$id!', expected: 'PERMISSION_DENIED' },
  { name: 'Forged client-side createdAt timestamp', path: 'listings/l1', expected: 'PERMISSION_DENIED' },
  { name: 'Terminal status tampering on approved report', path: 'reports/r1', expected: 'PERMISSION_DENIED' },
  { name: 'Non-admin hour equivalent rate tampering', path: 'config/platform', expected: 'PERMISSION_DENIED' },
  { name: 'Non-delegate CEO vote', path: 'ceo_votes/u1', expected: 'PERMISSION_DENIED' },
  { name: 'Unbounded enabledOperations array (> 10)', path: 'almodear_apis/a1', expected: 'PERMISSION_DENIED' }
];
