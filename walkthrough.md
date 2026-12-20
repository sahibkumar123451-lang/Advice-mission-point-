# Audit, Security Hardening & Production Readiness Walkthrough

# Security Summary

## Vulnerabilities Identified & Resolved
1. **Hardcoded Admin Passcode Hash Removed (`firestore.rules`, `coachingLogic.ts`, `AdminPanel.tsx`)**:
   - Eliminated `DEFAULT_ADMIN_PASS_HASH`, `defaultAdminPassHash()`, and local client passcode validation bypasses from client JavaScript and Firestore Rules.
   - Removed the deprecated `acc_admin_passcode_hash_v1` local storage key on unlock screen mount.
2. **Trusted Backend Authentication, Brute-Force Protection & Session Expiry (`src/server/adminAuth.ts`, `api/admin.ts`, `server.ts`, `vercel.json`)**:
   - Added `/api/admin/login`, `/api/admin/session`, and `/api/admin/logout` on both Express and Vercel Serverless (`/api/admin.ts`).
   - Passcode authentication validates timing-safely against `process.env.ADMIN_PASSCODE` (returning `503 PASSCODE_NOT_CONFIGURED` when unset instead of falling back to defaults).
   - Authorized Google Admin logins verify Firebase ID tokens via Google Identity Toolkit against the admin allowlist (`sahibkumar123451@gmail.com`, `hariomkumar1169@gmail.com`).
   - Enforced per-IP sliding-window rate limiting: 5 consecutive failed attempts within 15 minutes trigger a 15-minute `429 RATE_LIMITED` lockout with `Retry-After` and live UI countdown.
   - Issued `HttpOnly; SameSite=Lax; Secure` (on HTTPS) HMAC-SHA256 signed cookies with a **30-minute inactivity timeout** and **2-hour maximum lifetime**, automatically locking both `AdminPanel` and `AiTrainingModePanel` on timeout or expiry.
3. **Firestore Security Rules Hardening (`firestore.rules`, `firebase-blueprint.json`)**:
   - Locked `adminConfig` creation/updates strictly to `isAdmin()`.
   - Blocked unauthenticated listing/reading of unpublished drafts (`published == false`) across `galleryItems`, `learningHubItems`, and `dailyUpdates`.
   - Blocked unauthenticated reads of unapproved student ratings (`approvedForPublic == true` enforced on public `feedbackRatings` queries).
   - Locked `studentProfiles` (`list`, `get`, `create`, `update`) to `isAdmin()` or authenticated owner (`ownerUid == request.auth.uid`).
   - Added owner-isolated `/studentNotes/{uid}/items/{noteId}` schema and access rules (`request.auth.uid == uid`).
   - Verified with `@firebase/eslint-plugin-security-rules` (0 errors) and deployed live via `DeployRules`.
4. **Data Privacy & Real Cloud Synchronization (`notesIndexedDb.ts`, `firebaseClient.ts`, `selfNotesLogic.ts`)**:
   - Replaced the previous local-mirror pseudo-sync with genuine Firestore sync (`studentNotes/{uid}/items/{noteId}`) paired with `reconcileRemoteWithLocalNotes`, offline queue preservation (never falsely marking offline writes `synced`), and exponential backoff retry scheduling (`computeSyncRetryDelayMs`).

## Dependency & Runtime Security Audit
- Executed `bun audit` against `bun.lock`: reported 30 transitive advisories (primarily in build/dev tooling such as `cross-spawn`, `glob`, `minimatch`, and nested transitive deps in `@xenova/transformers`/`sharp` and Firebase legacy gRPC compat sub-packages — none in browser DOM execution of admin/student user flows).
- Verified `vercel.json` and `server.ts` HTTP headers (`X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Cache-Control: no-store` on `/api/admin/*`) and confirmed Workbox SW `navigateFallbackDenylist` excludes `/api/`.

## Required Production Configuration Checklist
Before deploying to Vercel or hosting in production:
1. Configure server environment secrets in hosting settings (see `.env.example`):
   - `ADMIN_PASSCODE` — strong administrator passcode verified by `/api/admin/login` (must match the passcode hash saved in Cloud Firestore when rotating).
   - `SESSION_SECRET` — high-entropy random secret (`>= 32` characters) for HMAC-SHA256 admin session cookies.
2. In **Firebase Console → Authentication → Settings**:
   - Add your production domain(s) to **Authorized domains** for Google Admin sign-in.
   - Enable **Anonymous Authentication** (if not already enabled) so students on multiple devices receive scoped Firebase UIDs for `/studentNotes/{uid}/items/*` and `/studentProfiles/*` cloud sync (without losing local IndexedDB offline storage if disabled).

---

## PoC Verification
- **Firestore Security Rules ESLint**: `npx eslint firestore.rules` passed cleanly (exit code `0`).
- **Firestore Rules Deployment**: Executed `fax.DeployRules` RPC against `firestore.rules` — succeeded.
- **Automated Test Suite**: Verified **76/76 passing unit & integration tests** via `npx --yes tsx --test src/utils/*.test.ts`, including:
  - Unset `ADMIN_PASSCODE` returning `503` with zero hardcoded fallback.
  - 5-attempt brute-force lockout (`429 RATE_LIMITED`), timing-safe verification, tampered HMAC cookie rejection, and 30-min idle / 2-hour max TTL expiration.
  - Google Admin token allowlist enforcement (`200` allowed admin vs `403` non-admin).
  - Static invariant scan confirming zero hardcoded SHA-256 admin pass hashes in `firestore.rules` and `coachingLogic.ts`.
  - Bulk parsing (`parseDirectBulkText`, `parseJsonDataset`, `parseJsonlDataset`, `parseCsvDataset`, `parseBackupRestoreDataset`), duplicate scanning (`findDuplicateKnowledgeIds`), PDF chunking up to 250 pages, and sub-500ms indexed + IDF-weighted Hindi/Hinglish/English search benchmark across **2,500+ records**.
  - Offline queue preservation, exponential retry backoff (`scheduleSyncRetryFailure`), and multi-device remote/local reconciliation (`reconcileRemoteWithLocalNotes`).
- **Bulk Knowledge & Admin Management UI (`AiTrainingModePanel.tsx`, `AssistantScreen.tsx`, `firebaseClient.ts`)**:
  - Added paginated cloud sync (`loadAiKnowledgeBaseFromCloud(5000)`), Direct Bulk Text paste (`Q = A`, `Q:/A:`, `प्रश्न:/उत्तर:`), non-destructive backup restore, multi-select bulk category change, bulk delete, and one-click duplicate cleanup.
- **TypeScript & Production Bundle Verification**: Co-verified via `tsc --noEmit` (`npm run lint`) and `vite build` (`compile_applet`).
