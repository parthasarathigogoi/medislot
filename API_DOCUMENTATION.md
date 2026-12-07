# MediSlot API (Hour 2 + Hour 4 Hardening)

The SAM HTTP API runs in `ap-south-1`. All requests and responses are JSON. Error bodies have the shape `{ "error": { "code": "...", "message"?: "...", "details"?: ... } }`. Authentication errors return `401`; role or ownership failures return `403`; invalid lifecycle transitions or slot conflicts return `409`.

## Authentication

### `POST /auth/login`

Body: `{ "email": "patient@example.com", "password": "at-least-8-characters" }`.

Returns an eight-hour HS256-signed JWT and safe user profile (`passwordHash` is stored only in DynamoDB as BCrypt and never returned). Send the token as `Authorization: Bearer <token>`.

## Appointments

### `GET /doctors` (Authenticated)

Returns the directory of doctor profiles used by the appointment form. Password hashes are excluded.

### `POST /appointments` (Patient)

Creates a `BOOKED` appointment. Body: `doctorId`, `appointmentDate` (`YYYY-MM-DD`, real calendar date, not in the past), `appointmentTime` (`HH:MM` 24-hour format), and optional `reason` and validated `idProofKey`. A conflicting slot returns `409 SLOT_NOT_AVAILABLE` with message `"Slot Not Available"`.

### `GET /appointments` (Authenticated)

- **Patient:** Sees only their own appointments (`patient-index`); any `patientId` or `doctorId` query parameter is ignored.
- **Doctor:** Sees only appointments assigned to them (`doctor-date-index`), optionally narrowed by `patientId`.
- **Admin:** Must provide `?doctorId=<id>`, `?patientId=<id>`, or `?date=YYYY-MM-DD`.

Supported query filters & pagination:
- `status=BOOKED|CONFIRMED|COMPLETED|CANCELLED`
- `date=YYYY-MM-DD` (validated calendar date)
- `search=<term>` (case-insensitive match on `patientName`, `appointmentId`, or `doctorId`)
- `page=<n>&limit=<1..100>` (defaults to `page=1`, `limit=10`; response shape: `{ items, total, page, pageSize, totalPages, counts }`)

### `GET /appointments/{id}` (Owner / assigned doctor / Admin)

Returns appointment details (`403 FORBIDDEN` for other patients or unassigned doctors).

### `PATCH /appointments/{id}`

- **Patient owner:** May change only `reason` on `BOOKED` or `CONFIRMED` appointments. Attempting to modify `status` or reschedule returns `403 FORBIDDEN`.
- **Assigned Doctor / Admin:** May change `reason`, `status`, and reschedule (`doctorId`, `appointmentDate`, `appointmentTime`) atomically via `TransactWriteItems`.
- Valid status paths: `BOOKED → CONFIRMED → COMPLETED`, `BOOKED → CANCELLED`, and `CONFIRMED → CANCELLED`. Invalid jumps return `409 INVALID_STATUS_TRANSITION`.

### `DELETE /appointments/{id}`

Patient owner, assigned doctor, or admin can cancel a `BOOKED` or `CONFIRMED` appointment. Cancelling a `COMPLETED` or `CANCELLED` appointment returns `409 INVALID_STATUS_TRANSITION`. Valid cancellations retain the record as `CANCELLED` while deleting its `MediSlot_SlotLocks` item atomically.

## Private Document Uploads & Downloads (S3)

### `POST /appointments/{id}/id-proof/upload-url` (Patient owner)

Body: `{ "filename": "id-proof.pdf", "contentType": "application/pdf", "size": 12345 }`.
- Accepts `application/pdf` (`.pdf`) or `image/jpeg` (`.jpg` / `.jpeg`), maximum `2 MB` (`2097152` bytes), no path traversal (`..`).
- Rejected if appointment is `COMPLETED` or `CANCELLED`.
- Returns a five-minute private S3 presigned `PUT` URL bound to `Content-Type` and `Content-Length`.

### `POST /appointments/{id}/prescription/upload-url` (Assigned Doctor / Admin)

Body: `{ "filename": "prescription.pdf", "contentType": "application/pdf", "size": 12345 }`.
- Allowed **only** when appointment status is `CONFIRMED` (`409 PRESCRIPTION_REQUIRES_CONFIRMED_APPOINTMENT` otherwise).
- Accepts `application/pdf` (`.pdf`) up to `2 MB`.
- Returns a five-minute private S3 presigned `PUT` URL.

### `GET /appointments/{id}/id-proof/download-url` & `GET /appointments/{id}/prescription/download-url` (Owner / assigned doctor / Admin)

Verifies role/ownership via `canAccess` and returns a five-minute private S3 presigned `GET` URL (`404 DOCUMENT_NOT_FOUND` if no key is attached). The S3 bucket keeps all public access blocked.

## Operational Setup

1. Copy `.env.example` to a local ignored `.env` or `.env.local` as needed; never commit AWS credentials or `JWT_SECRET`.
2. Store a strong secret before deploy: `aws ssm put-parameter --region ap-south-1 --name /medislot/jwt-secret --type SecureString --value '<generated-secret>'`.
3. In `backend/`: `npm install`, `npm run typecheck`, `npm test`, then `sam build`.
4. After review, deploy in Hour 5 with `sam deploy --guided --region ap-south-1`. Deployment has not been performed yet.
