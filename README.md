# MediSlot – Mini Doctor Appointment System

**Problem C** | Built with Next.js, React, TypeScript, Tailwind CSS, and a serverless AWS backend (`ap-south-1`).

---

## Project Structure

```text
medislot/
├── frontend/               # Next.js (App Router, src/, TypeScript, Tailwind CSS, static export)
├── backend/                # AWS SAM + Lambda + API Gateway + DynamoDB + S3 (ap-south-1)
├── docs/                   # Supplementary architecture notes
├── API_DOCUMENTATION.md    # REST/HTTP API contract, RBAC, and S3 presigned upload/download endpoints
├── DATABASE_DESIGN.md      # DynamoDB tables, GSIs, and TransactWriteItems slot locking
├── UI_SKETCH.md            # Wireframes for Login, Role Dashboards, and Appointments
├── README.md
├── MISTAKES.md
├── .env.example
└── .gitignore
```

## Technology Stack

- **Frontend:** Next.js 16 (App Router, `src/`), React 19, TypeScript, Tailwind CSS, `lucide-react`, `zod`, `vitest`
- **Backend:** AWS Lambda (Node.js 22), Amazon API Gateway HTTP API, Amazon DynamoDB, Amazon S3 (`ap-south-1`, CLI profile `medislot`), `bcryptjs`, `jsonwebtoken`, `zod`, `vitest`
- **Hosting (Planned Hour 5):** Amazon S3 Static Website + CloudFront (no Docker, no EC2, no Vercel)

## Implemented Pages & Components

- `/` — Portal landing overview
- `/login` — Zod-validated sign-in backed by `POST /auth/login` (JWT stored in `sessionStorage` with client-side expiry cleanup)
- `/dashboard` — Role-aware dashboard with live API counts, search by patient name/ID, status & date filters, and 10-per-page pagination
- `/appointments` — Patient booking form (blocked slot disabling + PDF/JPEG <= 2 MB ID proof upload) and Doctor/Admin status transitions (`Confirm`, `Complete`, PDF prescription upload, `Cancel`)
- `/admin` — Admin guard rendering `Access Denied` for non-admin users
- **Reusable Components:** `Navbar`, `Sidebar`, `StatusBadge`, `AppShell`

## Verification & Local Commands

### Backend (`backend/`)

```bash
cd backend
npm install
npm run typecheck   # tsc --noEmit
npm test            # vitest run (17 tests across status, validation, and API integration)
```

### Frontend (`frontend/`)

```bash
cd frontend
npm install
npm run typecheck   # tsc --noEmit
npm test            # vitest run (7 tests across filters/200-record pagination, schemas, and API client)
npm run lint        # eslint
npm run build       # Produces static export in frontend/out/
```

## Frontend Deployment to Private S3 + CloudFront (Separate from SAM Deploy)

SAM provisions the private `FrontendBucket` and `FrontendDistribution`, while uploading the Next.js static export (`frontend/out/`) and invalidating CloudFront are executed separately after stack deployment:

```bash
# 1. Read stack outputs
FRONTEND_BUCKET=$(aws cloudformation describe-stacks --profile medislot --region ap-south-1 --stack-name medislot-prod --query "Stacks[0].Outputs[?OutputKey=='FrontendBucketName'].OutputValue" --output text)
DIST_ID=$(aws cloudformation describe-stacks --profile medislot --region ap-south-1 --stack-name medislot-prod --query "Stacks[0].Outputs[?OutputKey=='CloudFrontDistributionId'].OutputValue" --output text)

# 2. Build static export pointing to API Gateway
cd frontend
NEXT_PUBLIC_API_BASE_URL="https://o8agjln93b.execute-api.ap-south-1.amazonaws.com" npm run build

# 3. Upload static files to the private FrontendBucket (never make bucket public)
aws s3 sync out/ "s3://${FRONTEND_BUCKET}/" --delete --profile medislot --region ap-south-1

# 4. Invalidate CloudFront edge cache
aws cloudfront create-invalidation --profile medislot --distribution-id "${DIST_ID}" --paths "/*"
```

## Documentation

- [API Documentation](API_DOCUMENTATION.md)
- [Database Design](DATABASE_DESIGN.md)
- [UI Wireframes](UI_SKETCH.md)
- [Mistakes & Lessons Learned](MISTAKES.md)
