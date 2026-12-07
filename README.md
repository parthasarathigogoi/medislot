# MediSlot – Mini Doctor Appointment System

**Problem C** | Built with Next.js, React, TypeScript, and Tailwind CSS, designed for a serverless AWS backend (`ap-south-1`).

---

## Project Structure

```text
medislot/
├── frontend/               # Next.js (App Router, src/, TypeScript, Tailwind CSS, static export)
├── backend/                # Reserved for Hour 2 (AWS Lambda + API Gateway + DynamoDB + S3)
├── docs/                   # Supplementary architecture notes
├── DATABASE_DESIGN.md      # DynamoDB tables, GSIs, and TransactWriteItems slot locking
├── UI_SKETCH.md            # Wireframes for Login, Role Dashboards, and Appointments
├── README.md
├── MISTAKES.md
├── .env.example
└── .gitignore
```

## Technology Stack

- **Frontend (Hour 1):** Next.js 16 (App Router, `src/`), React 19, TypeScript, Tailwind CSS, `lucide-react`, `zod`
- **Backend (Planned Hour 2):** AWS Lambda, API Gateway, DynamoDB, Amazon S3 (`ap-south-1`, CLI profile `medislot`)
- **Hosting (Planned):** Amazon S3 Static Website + CloudFront (no Docker, no EC2, no Vercel)

## Implemented Pages & Components (Hour 1)

- `/` — Portal landing overview
- `/login` — Zod-validated sign-in with Patient / Doctor / Admin demo role preview
- `/dashboard` — Role-aware clinical dashboard with KPIs, filters, and quick status actions
- `/appointments` — Add/Edit appointment form with live booked-slot blocking and Zod validation
- **Reusable Components:** `Navbar`, `Sidebar`, `AppointmentTable`, `AppointmentForm`, `StatusBadge`, `AppShell`

## Local Development & Static Build

```bash
cd frontend
npm install
npm run dev       # Local development server
npm run build     # Produces static export in frontend/out/
```

## Documentation

- [Database Design](DATABASE_DESIGN.md)
- [UI Wireframes](UI_SKETCH.md)
- [Mistakes & Lessons Learned](MISTAKES.md)
