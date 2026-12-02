# Security Specification — Advice Coaching Classes Firestore Rules

## 1. Data Invariants
1. All collections deny read/write by default unless explicitly permitted.
2. Document IDs match `^[a-zA-Z0-9_\-]+$` (1..128 chars).
3. Every string field has strict `.size()` bounds; every array field has `.size() <= MAX` bounds and validates index 0 element type/size.
4. `coachingConfig/main`, `socialLinksConfig/main`, `teacherConfig/main`, `galleryItems`, `learningHubItems`, and `dailyUpdates` can ONLY be created, modified, or deleted by verified Admins (`isAdmin()`).
5. Client-supplied timestamps are ignored; `createdAt == request.time` on create and `updatedAt == request.time` on write, with `createdAt` immutable on update.
6. Public visitors submitting to `/feedbackRatings/{feedbackId}`:
   - Do not need email or phone number (only `fullName` 2..120 chars and integer `rating` 1..5 are required).
   - Cannot self-approve (`approvedForPublic` must be absent or `false` on `create`).
   - Can NEVER view unapproved feedback or any legacy document containing an `email` field.
   - Only `isAdmin()` may update `/feedbackRatings/{feedbackId}` (strictly `affectedKeys().hasOnly(['approvedForPublic'])`) or delete it.

## 2. Adversarial Payloads Blocked ("Dirty Dozen")
1. Self-approving feedback on create (`approvedForPublic: true`).
2. Listing unapproved feedbacks publicly (`getDocs(collection(db, 'feedbackRatings'))` without `where('approvedForPublic', '==', true)`).
3. Reading/listing legacy feedback document containing `email` publicly even if mutated.
4. Feedback rating out of bounds (`rating: 0` or `rating: 6` or float `4.5`).
5. Visitor update attempt on feedback (`feedback: "hacked"`, `rating: 5`).
6. Non-admin write to `coachingConfig/main` (`features: [...]` injection or defacement).
7. Shadow field injection (`isVerified: true` on `coachingConfig/main`, `galleryItems`, or `feedbackRatings`).
8. Unbounded array injection (`features` with 50 items or non-string entry).
9. Unverified auth token spoofing admin email (`email_verified: false`).
10. Oversized ID poisoning on `{itemId}` or `{feedbackId}` (>128 chars or `/../`).
11. Backdated/forged `createdAt` or `updatedAt` timestamp mismatching `request.time`.
12. Mutating immutable `createdAt` during `galleryItems` / `dailyUpdates` update.
