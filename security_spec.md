# Firestore Security Specification (SR Kidney Care / Odisha Dialysis Network)

## Data Invariants
1. **No Client-Side Admin Elevation**: Clients can NEVER write to `/admins/{userId}` or modify `role`, `unitId`, or `unitApprovalStatus` on `/userProfiles/{userId}`.
2. **Unauthenticated Default-Deny**: All collections deny unauthenticated reads and writes.
3. **Unit Isolation**: A signed-in `Unit Manager` or `Accountant` can only read/access operational records where `resource.data.unitId == userProfile().unitId` AND `userProfile().unitApprovalStatus == 'Approved'`.
4. **Admin-Only Collections**: `/partnerHospitals` and staff creation/deletion/role changes are strictly restricted to verified `isAdmin()` users.
5. **Accountant Restrictions**: Accountants cannot modify `/weeklyRosters` or `/staffMembers`.
6. **Zero Patient PII**: Documents must only store operational facility, machine, anonymized batch billing, inventory, and staff role fields.

## Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated read on `/dialysisUnits/unit-bbs-01`.
2. Authenticated non-admin write to `/admins/{myUid}` attempting self-elevation.
3. Authenticated non-admin update to `/userProfiles/{myUid}` changing `role` to `"Admin"`.
4. Authenticated non-admin update to `/userProfiles/{myUid}` changing `unitApprovalStatus` to `"Approved"`.
5. `Pending` Unit Manager reading `/dialysisUnits/unit-bbs-01`.
6. `Approved` Unit Manager for `unit-bbs-01` reading `/dialysisUnits/unit-ctc-01` (cross-unit read).
7. Unit Manager or Accountant reading `/partnerHospitals/hosp-bbs-01`.
8. Unit Manager creating a new document in `/staffMembers` (Admin-only).
9. Accountant writing to `/weeklyRosters` (Admin & Unit Manager only).
10. Oversized document ID (`> 128` chars or invalid characters) on `/dialysisUnits/{id}`.
11. Shadow field injection (`{ ..., "isAdmin": true }`) on `/dialysisUnits/{id}` update.
12. Unbounded string payload (`unitName` > 140 chars) on `/dialysisUnits/{id}`.
