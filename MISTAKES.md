# MediSlot – Mistakes & Lessons Learned Log

Tracking technical issues discovered and resolved during development so they are not repeated.

---

## Hour 1

1. **Next.js `cacheComponents` & `partialPrefetching` vs. Static Export (`output: "export"`):**
   - *Issue:* Default Next.js 16 config enabled `cacheComponents: true` and `partialPrefetching: true`, which are incompatible with `output: "export"` for S3 static hosting.
   - *Fix:* Disabled both flags in `frontend/next.config.ts` and enabled `output: "export"`, `trailingSlash: true`, and `images: { unoptimized: true }`.

2. **Nested `.git` inside `frontend/`:**
   - *Issue:* `create-next-app` initialized a `.git` repository inside `frontend/`, which would treat `frontend/` as an embedded submodule/gitlink instead of tracking it inside the root monorepo.
   - *Fix:* Removed `frontend/.git` and initialized the single repository at the workspace root (`medislot/`).

3. **App Directory Placement (`src/` vs root `app/`):**
   - *Issue:* Initial scaffold placed `app/` at `frontend/app/` rather than `frontend/src/app/`, and `tsconfig.json` mapped `@/*` to `./*`.
   - *Fix:* Moved `app/` into `frontend/src/app/` and updated `tsconfig.json` path mapping to `@/* -> ./src/*`.

4. **`useSearchParams()` in Static Export:**
   - *Issue:* Calling `useSearchParams()` directly in a page component causes static export build failures unless wrapped in a `<Suspense>` boundary.
   - *Fix:* Wrapped `AppointmentsContent` inside `<Suspense>` in `frontend/src/app/appointments/page.tsx`.

5. **DynamoDB GSI Uniqueness Misconception:**
   - *Lesson:* DynamoDB GSIs do not enforce unique constraints and are eventually consistent. Preventing double bookings requires a dedicated `MediSlot_SlotLocks` table keyed by `slotKey` (`<doctorId>#<appointmentDate>#<appointmentTime>`) combined with `TransactWriteItems` and `ConditionExpression: "attribute_not_exists(slotKey)"`.
