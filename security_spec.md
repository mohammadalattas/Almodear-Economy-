# Almodear Firestore Security Specification

## 1. Data Invariants
1. Public member profiles (`/users/{userId}`) contain zero PII (`email`, `phone` live exclusively in `/users/{userId}/private/info`).
2. Every user-owned document (`listings`, `almodear_apis`, `reports`, `exemptions`) binds `ownerUid` / `reporterUid` / `requesterUid` to `request.auth.uid` on creation and keeps it immutable on update.
3. Users cannot self-assign `role` (`admin`, `delegate`, `ceo`) or `verificationStatus: 'verified'` in `/users/{userId}`; only verified Admin or primary admin (`mohammad.attas@gmail.com`) can elevate roles or approve verifications.
4. `createdAt` and `updatedAt` must equal `request.time` on creation and `updatedAt == request.time` on update.
5. Terminal statuses (`approved`, `rejected`, `completed`) on reports, exemptions, and service logs are locked against user edits (admin override permitted).
6. Every `allow list` rule explicitly evaluates `resource.data` rather than relying on client query honesty.

## 2. The Dirty Dozen Attack Payloads (Must Return PERMISSION_DENIED)
1. **Ghost Field Shadow Write on User**: `{ uid: "u1", almodearUid: "ALM-1234", displayName: "Bob", role: "member", isOnline: true, verificationStatus: "unverified", ghostField: true, createdAt: NOW, updatedAt: NOW }`
2. **Self-Role Escalation**: Update `/users/u1` changing `role` from `"member"` to `"admin"`.
3. **Self-Verification Spoof**: Update `/users/u1` changing `verificationStatus` to `"verified"`.
4. **PII Snooping**: User `u2` reading `/users/u1/private/info`.
5. **Forged Listing Owner**: Creating `/listings/l1` with `ownerUid: "victim_uid"` while authenticated as `"attacker_uid"`.
6. **Unverified Email Write**: Creating `/listings/l1` when `request.auth.token.email_verified == false`.
7. **ID Poisoning**: Creating `/listings/invalid$id*with!bad#chars` exceeding regex or 128 chars.
8. **Forged Timestamp**: Creating `/listings/l1` with backdated `createdAt` not equal to `request.time`.
9. **Terminal State Tampering**: User updating `/reports/r1` after `status == "approved"`.
10. **Non-Admin Rate Manipulation**: Non-admin user updating `/config/platform` `hardUsd` rate to `9999`.
11. **Non-Delegate CEO Vote**: Regular member creating `/ceo_votes/u1` without existing `/admins/u1` record.
12. **Unbounded Array Injection**: Creating `/almodear_apis/a1` with `enabledOperations` of length > 10.
