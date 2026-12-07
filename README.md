# MediSlot — Mini Doctor Appointment System

MediSlot is a serverless appointment-management application with separate Patient, Doctor, and Admin experiences. It uses Next.js for the static frontend and AWS Lambda, API Gateway HTTP API, DynamoDB, and private S3 for the backend.

## Features

- **Patient portal** — public registration, secure sign-in, approved-doctor directory, slot booking, ID-proof upload, appointment search, filtering, pagination, and cancellation.
- **Doctor portal** — access for approved doctors only; assigned appointment search/filtering, status changes, and confirmed-appointment prescription uploads.
- **Admin portal** — doctor application review, approve/reject workflow, and creation of additional administrator accounts.
- **Booking safety** — DynamoDB transactional slot locks prevent a doctor/date/time double booking.
- **Security** — BCrypt password hashing, short-lived JWTs, Lambda-enforced RBAC, private S3 objects, presigned upload/download URLs, Zod validation, and DynamoDB conditional writes.

## Architecture

```text
Next.js static frontend
        │ HTTPS + Bearer JWT
        ▼
API Gateway HTTP API + Lambda request authorizer
        │
        ▼
Lambda (Node.js 22) ─── DynamoDB
        │                 ├── UsersTable
        │                 ├── AppointmentsTable
        │                 └── SlotLocksTable
        └── private S3 documents (presigned URLs)
```

The backend runs in `ap-south-1`. Infrastructure is defined with AWS SAM and uses ZIP/esbuild Lambda builds—no Docker, EC2, Firebase, MongoDB, or Vercel.

## Routes

| Route | Audience | Purpose |
|---|---|---|
| `/register` | Public | Patient registration and doctor application |
| `/login` | Public | Role-aware sign-in |
| `/dashboard` | Patient/Admin | Appointment overview, search, filters, and pagination |
| `/appointments` | Authenticated | Patient booking and permitted appointment actions |
| `/doctor` | Approved Doctor | Doctor appointment queue and prescription workflow |
| `/admin` | Admin | Doctor approval/rejection and admin management |

Frontend guards provide an Access Denied screen for inappropriate routes. API Gateway and Lambda authorization remain authoritative: patients cannot call doctor/admin endpoints, and non-admins cannot call approval endpoints directly.

## Local setup

### Prerequisites

- Node.js 22+
- npm
- AWS SAM CLI only for backend packaging/validation
- An API Gateway URL configured locally; never put AWS credentials or JWT secrets in frontend variables.

### Configure the frontend

Create `frontend/.env.local` locally (it is ignored by Git):

```env
NEXT_PUBLIC_API_BASE_URL=https://your-api-id.execute-api.ap-south-1.amazonaws.com
```

### Install and run

```bash
cd backend
npm install
npm run typecheck
npm test
npm run build

cd ../frontend
npm install
npm run typecheck
npm test
npm run lint
npm run build
npm run dev
```

The static export is written to `frontend/out/`.

## Creating the first administrator securely

Administrator accounts are not publicly self-registered. Use the local interactive seeder only once an AWS operator has approved the account creation.

```bash
cd backend
node scripts/seed-admin.mjs
```

The script asks for name, email, phone, and password. Password entry is hidden, validated locally, BCrypt-hashed with 12 rounds, and never printed. It checks for an existing email and uses a deterministic admin ID with a DynamoDB conditional write to prevent duplicate same-email accounts. Do not pass a password as a command-line argument or put it in a file.

After the script completes, sign in at `/login`; an `ADMIN` role is redirected to `/admin`.

## Demo workflow

### Patient

1. Open `/register`, choose **Patient**, and create an account.
2. Sign in at `/login`; successful login redirects to `/dashboard`.
3. Open `/appointments`, select an approved doctor, date, and available time.
4. Optionally attach a PDF/JPEG ID proof up to 2 MB.
5. Verify that a taken slot displays **Slot Not Available** and that the appointment appears in the dashboard.

### Doctor

1. Open `/register`, choose **Doctor**, and submit clinical details.
2. The account remains `PENDING_APPROVAL`; login is intentionally blocked.
3. An admin approves the application in `/admin`.
4. The doctor signs in and is redirected to `/doctor`.
5. Confirm or complete assigned appointments. Upload a PDF prescription only after an appointment is confirmed.

### Admin

1. Create the first admin with `backend/scripts/seed-admin.mjs`.
2. Sign in at `/login`; the role redirects to `/admin`.
3. Review pending doctor applications and approve or reject each one.
4. Use the admin console to create further admin accounts if required.

## Verification

The test suites cover authentication, JWT expiry/rejection, registration, RBAC, appointment ownership, double-booking, status transitions, uploads, filtering, API client behavior, and 200-record pagination fixtures.

```bash
cd backend
npm test
npm run typecheck
sam validate --config-file samconfig.toml --template-file template.yaml
npm run build

cd ../frontend
npm test
npm run typecheck
npm run lint
npm run build
```

## Deployment notes

Do not deploy from this submission checklist. Before an AWS deployment, review the SAM change set and ensure:

- The production CloudFront URL is included in API Gateway CORS.
- Existing doctor accounts are backfilled to `accountStatus: APPROVED` where appropriate, so they are not blocked by the approval policy.
- `NEXT_PUBLIC_API_BASE_URL` is set only at build time for the frontend.
- The JWT secret remains a SecureString in SSM Parameter Store and is never exposed to the frontend.
- The private documents bucket remains blocked from public access.

For the API contract, see [API_DOCUMENTATION.md](API_DOCUMENTATION.md). The DynamoDB design is in [DATABASE_DESIGN.md](DATABASE_DESIGN.md).
