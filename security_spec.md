# KKU Startup Firestore Security Specification

## 1. Data Invariants
1. **Default Deny**: All unmatched paths are explicitly denied (`allow read, write: if false;`).
2. **No PII Storage**: None of the Firestore collections store private emails, phone numbers, or addresses.
3. **Verified Identity for Writes**: All write operations require `request.auth != null && request.auth.token.email_verified == true`.
4. **Immutable Ownership & Timestamps**: `ownerId` / `authorId` and `createdAt` cannot be altered after creation; `createdAt == request.time` on create and `updatedAt == request.time` on create/update.
5. **Strict Schema Enforcement**: Every write passes a standalone `isValid[Entity](data)` helper enforcing exact keys (`hasAll` + `hasOnly`), string `.size()` limits, numeric bounds, and enum allowlists.
6. **Terminal State Locking**: In `memberTasks`, once `status == 'archived'`, non-admin updates are blocked permanently.
7. **Query-Level Security**: Every `allow list` checks `resource.data` directly (`resource.data.isPublished == true` for public catalogs, `resource.data.visibility == 'club'` for signed-in member tasks).
8. **Admin Isolation**: Only the verified bootstrapped admin (`godboat.ch@gmail.com` with `email_verified == true`) or UIDs listed in `/admins/{uid}` may modify `clubSettings` or other users' documents.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on Task Create**: Adding `isAdmin: true` or `extraFlag: 1` to `/memberTasks/{id}` -> MUST DENY via `hasOnly`.
2. **Identity Spoofing on Task Create**: Setting `ownerId: "victim_uid"` while authenticated as `"attacker_uid"` -> MUST DENY via `data.ownerId == request.auth.uid`.
3. **Unverified Email Write**: Authenticated user with `email_verified: false` creating an announcement -> MUST DENY via `isVerifiedUser()`.
4. **Admin Email Spoofing**: User claiming `email: "godboat.ch@gmail.com"` with `email_verified: false` updating `/clubSettings/public` -> MUST DENY via `email_verified == true`.
5. **Path ID Poisoning**: Creating `/memberTasks/invalid$id!with*badchars` or a 200-char ID -> MUST DENY via `isValidId()`.
6. **Resource Exhaustion (1MB String)**: Submitting `title` with 5000 characters in `/announcements/{id}` -> MUST DENY via `data.title.size() <= 140`.
7. **Timestamp Forgery**: Creating a project with client-fabricated `createdAt` not equal to `request.time` -> MUST DENY via `incoming().createdAt == request.time`.
8. **Immutable Field Tampering**: Updating a `memberTask` to change `ownerId` or `createdAt` -> MUST DENY via `affectedKeys().hasOnly(...)` and immutability check.
9. **Value Poisoning on Allowed Update Key**: Updating `progress` on `/memberTasks/{id}` to `9999` or `"hacked"` -> MUST DENY via `isValidMemberTask(incoming())`.
10. **Terminal State Violation**: Updating a `memberTask` whose existing `status` is `'archived'` as a non-admin owner -> MUST DENY via `existing().status != 'archived'`.
11. **Unauthorized Member Task List by Anonymous User**: Unauthenticated client listing `/memberTasks` -> MUST DENY via `isSignedIn()`.
12. **Privilege Escalation to Admins Collection**: Standard user writing `/admins/{selfUid}` -> MUST DENY via `isAdmin()`.
