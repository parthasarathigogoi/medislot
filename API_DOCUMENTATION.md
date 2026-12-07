# MediSlot API (Hour 2)

The SAM HTTP API runs in `ap-south-1`. All requests and responses are JSON. Error bodies have the shape `{ "error": { "code": "..." } }`. Authentication errors are `401`; role or ownership failures are `403`.

## Authentication

### `POST /auth/login`

Body: `{ "email": "patient@example.com", "password": "at-least-8-characters" }`.

Returns an eight-hour signed JWT and safe user profile. Password hashes are BCrypt values stored only in DynamoDB. Send the token as `Authorization: Bearer <token>`.

## Appointments

### `GET /doctors` (Authenticated)

Returns the directory of doctor profiles used by the appointment form. Password hashes are excluded.

### `POST /appointments` (Patient)

Creates a `BOOKED` appointment. Body: `doctorId`, `appointmentDate` (`YYYY-MM-DD`), `appointmentTime` (`HH:MM`), and optional `reason` and `idProofKey`. A conflicting slot returns `409 SLOT_NOT_AVAILABLE` and `Slot Not Available`.

### `GET /appointments` (Authenticated)

Patients see only their appointments; doctors only their own schedule. Admins must send `?doctorId=<id>` or `?date=YYYY-MM-DD`. Permitted results may be filtered with `&status=BOOKED|CONFIRMED|COMPLETED|CANCELLED`.

### `GET /appointments/{id}` (Owner / assigned doctor / Admin)

Returns appointment details.

### `PATCH /appointments/{id}`

Patients may change only `reason`. Doctors/Admins may change `reason`, status, and reschedule details. Valid paths are `BOOKED → CONFIRMED → COMPLETED`, `BOOKED → CANCELLED`, and `CONFIRMED → CANCELLED`; invalid jumps return `409 INVALID_STATUS_TRANSITION`.

### `DELETE /appointments/{id}`

Patient owner, assigned doctor, or admin can cancel a BOOKED/CONFIRMED appointment. The appointment is retained as `CANCELLED` while its slot lock is removed atomically.

### `POST /appointments/{id}/prescription/upload-url` (assigned Doctor / Admin)

Body: `{ "filename": "prescription.pdf", "contentType": "application/pdf" }`. This is available only for a `CONFIRMED` appointment and returns a five-minute private S3 presigned PUT URL plus object key. The bucket and objects remain private.

### `POST /appointments/{id}/id-proof/upload-url` (Patient owner)

Body: `{ "filename": "id-proof.pdf", "contentType": "application/pdf" }` or JPEG. Returns a five-minute private presigned PUT URL and stores the private object key. Files must be PDF or JPEG and are validated again by the frontend before upload.

## Operational setup

1. Copy `.env.example` to a local ignored `.env` only if local tooling needs it; never put AWS credentials or `JWT_SECRET` in client-side Next.js variables.
2. Store a strong secret before deploy: `aws ssm put-parameter --region ap-south-1 --name /medislot/jwt-secret --type SecureString --value '<generated-secret>'`.
3. In `backend/`: `npm install`, `npm run typecheck`, `npm test`, then `sam build`.
4. After review, deploy with `sam deploy --guided --region ap-south-1`. Deployment has not been performed.

Users must be provisioned by a controlled admin process with a BCrypt password hash (12+ rounds). Registration is intentionally outside Hour 2 scope.
