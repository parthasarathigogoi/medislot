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

6. **Turbopack Child-Process Loopback & Tailwind CSS Compilation:**
   - *Issue:* Turbopack's default `childProcesses` loader strategy connects over loopback TCP (`127.0.0.1`), which fails with `EPERM` in restricted environments; falling back to `--webpack` bypassed `@tailwindcss/turbopack`, leaving uncompiled CSS.
   - *Fix:* Configured `experimental.turbopackPluginRuntimeStrategy: "forceWorkerThreads"` in `frontend/next.config.ts` and verified compiled Tailwind utilities in `frontend/out/_next/static/chunks/*.css`. Also replaced build-time Google Fonts network fetches with system font stacks in `layout.tsx` for reliable offline static builds.

---

## Hour 4 (Testing, Edge Cases, Security & Bug Fixing)

7. **SAM `/{proxy+}` Route Matching (`event.pathParameters?.id` was always `undefined`):**
   - *Issue:* `backend/template.yaml` routes `ANY /{proxy+}` to `ApiFunction`, so API Gateway populates `pathParameters.proxy` rather than `pathParameters.id`. All `GET/PATCH/DELETE /appointments/{id}` and upload-URL routes in `backend/src/index.ts` fell through to `404 NOT_FOUND`.
   - *Fix:* Replaced `event.pathParameters?.id` routing with explicit normalized `rawPath` regex matching for `/appointments/:id`, `/id-proof/upload-url`, `/prescription/upload-url`, and `/download-url`.

8. **Invalid Status Transition Returning `403` vs `409` & Dropped Fields on Reschedule:**
   - *Issue:* `DELETE /appointments/{id}` threw `403 FORBIDDEN` when cancelling a `COMPLETED` or `CANCELLED` appointment instead of `409 INVALID_STATUS_TRANSITION`; `PATCH /appointments/{id}` also returned early when rescheduling without applying `status`/`reason` or checking `#status = :expected`.
   - *Fix:* Separated ownership checks (`403 FORBIDDEN`) from invalid lifecycle transitions (`409 INVALID_STATUS_TRANSITION`), prevented patients from mutating `status` or rescheduling via `PATCH`, and unified slot-swap + status + reason updates into one atomic `TransactWriteCommand` with `#status = :expected`.

9. **JWT Verification & S3 Upload Validation Hardening:**
   - *Issue:* `actor()` accepted arbitrary `Authorization` prefixes without pinning `algorithms: ["HS256"]`; `uploadSchema` allowed `".."` filenames and arbitrary extensions (`.exe`) with valid MIME types; `DocumentsBucket` in `template.yaml` lacked `CorsConfiguration` for browser presigned `PUT` uploads.
   - *Fix:* Required `Bearer <token>` + `algorithms: ["HS256"]`, rejected `".."` and non-`.pdf`/`.jpg`/`.jpeg` filenames server-side and client-side, added private presigned `GET` download endpoints with `canAccess` checks, and added S3 `CorsConfiguration` while keeping `PublicAccessBlockConfiguration` locked down.

10. **Missing Backend Search/Pagination & Frontend Filter/Date/Validation Bugs:**
    - *Issue:* `GET /appointments` lacked `search`, `date` (for patients/doctors), `LastEvaluatedKey` paging, and `page`/`limit=10` pagination; `frontend/src/app/dashboard/page.tsx` used `JSON.stringify(a).includes(...)` instead of `appointmentFilters.ts` and lacked a date picker; `frontend/src/schemas/appointment.ts` allowed impossible calendar dates (`2026-02-30`), invalid 24h times (`25:99`), and 6-char passwords (while backend required 8); `Sidebar.tsx` failed active highlighting with `trailingSlash: true`; `frontend` lacked `vitest` for `appointmentFilters.test.ts`.
    - *Fix:* Added DynamoDB `LastEvaluatedKey` pagination + `?search=&status=&date=&page=&limit=10` on backend; wired `filterAppointments` + `paginate` + date picker into `dashboard/page.tsx`; aligned frontend Zod schemas and upload checks with backend; normalized `Sidebar` pathnames; installed `vitest` in `frontend/` and fixed React 19 `set-state-in-effect` lint issues cleanly.
