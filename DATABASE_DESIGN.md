# MediSlot – DynamoDB Database Design

**Region:** `ap-south-1` (Mumbai)  
**Billing Mode:** `PAY_PER_REQUEST` (On-Demand)  
**Backend Architecture (Planned Hour 2):** AWS Lambda + API Gateway + DynamoDB + Amazon S3

---

## 1. Overview & Design Goals

MediSlot is a Mini Doctor Appointment System supporting three roles (`PATIENT`, `DOCTOR`, `ADMIN`). The data layer must satisfy:

1. **Fast role-based reads** (patient's own appointments, doctor's daily schedule, admin clinic-wide view).
2. **Strict slot uniqueness** — two patients must never book the same doctor on the same date and time slot, even under simultaneous requests.
3. **Audit-safe cancellations and reschedules** — cancelling an appointment must free the time slot while preserving the historical appointment record.
4. **Secure document references** — store S3 object keys (`idProofKey`, `prescriptionKey`) rather than raw binary blobs or long-lived public URLs.

---

## 2. Table Definitions

### 2.1 `MediSlot_Users`

Stores patients, doctors, and administrators.

| Attribute | Type | Key / Index | Description |
| :--- | :--- | :--- | :--- |
| `userId` | `S` (String) | **PK** (Partition Key) | Unique identifier (e.g., `usr_01J...` ULID/UUID) |
| `name` | `S` (String) | — | Full display name (e.g., `Dr. Ananya Rao`) |
| `email` | `S` (String) | **GSI-1 PK** (`email-index`) | Lowercased email address used for login |
| `passwordHash` | `S` (String) | — | Salted password hash (never projected in API responses) |
| `role` | `S` (String) | **GSI-2 PK** (`role-index`) | Enum: `PATIENT` \| `DOCTOR` \| `ADMIN` |
| `accountStatus` | `S` (String) | — | Enum: `ACTIVE` (Patient/Admin) \| `PENDING_APPROVAL` \| `APPROVED` \| `REJECTED` (Doctor) |
| `phone` / `mobile` | `S` (String) | — | Contact phone (10–15 digits, optional `+`) |
| `medicalRegistrationNumber` | `S` (String) | — | Doctor registration number (unique via `MRN#` lock in `SlotLocksTable`) |
| `qualification` | `S` (String) | — | Doctor qualification (e.g., `MBBS, MD`) |
| `specialization` | `S` (String) | — | Clinical specialization (e.g., `Cardiology`) |
| `yearsOfExperience` | `N` (Number) | — | Whole years of experience (`0–70`) |
| `createdAt` | `S` (String) | — | ISO-8601 UTC timestamp (`2026-12-07T05:35:00Z`) |

#### Global Secondary Indexes (`MediSlot_Users`)

| Index Name | Partition Key | Sort Key | Projection | Access Pattern |
| :--- | :--- | :--- | :--- | :--- |
| `email-index` | `email` (`S`) | — | `ALL` | Authenticate user by email during `/login` |
| `role-index` | `role` (`S`) | `name` (`S`) | `INCLUDE` (`userId`, `name`, `email`, `mobile`) | List all doctors for the booking dropdown |

#### Example Item (`MediSlot_Users`)

```json
{
  "userId": "usr_doc_101",
  "name": "Dr. Ananya Rao",
  "email": "ananya.rao@medislot.in",
  "passwordHash": "$2b$12$exampleBcryptHashValueNeverExposed...",
  "role": "DOCTOR",
  "mobile": "+919811223344",
  "createdAt": "2026-12-07T05:30:00.000Z"
}
```

---

### 2.2 `MediSlot_Appointments`

Stores the full lifecycle of each appointment and references to S3 attachments.

| Attribute | Type | Key / Index | Description |
| :--- | :--- | :--- | :--- |
| `appointmentId` | `S` (String) | **PK** (Partition Key) | Unique identifier (e.g., `apt_01J...`) |
| `patientId` | `S` (String) | **GSI-1 PK** (`patient-index`) | References `MediSlot_Users.userId` |
| `patientName` | `S` (String) | — | Denormalized patient name for fast table rendering |
| `doctorId` | `S` (String) | **GSI-2 PK** (`doctor-date-index`) | References `MediSlot_Users.userId` (`role = DOCTOR`) |
| `appointmentDate` | `S` (String) | **GSI-1 SK**, **GSI-2 SK**, **GSI-3 PK** | Calendar date in `YYYY-MM-DD` (e.g., `2026-12-08`) |
| `appointmentTime` | `S` (String) | **GSI-3 SK** (`date-index`) | 24-hour slot start time `HH:MM` (e.g., `10:30`) |
| `slotKey` | `S` (String) | — | Deterministic slot identifier: `<doctorId>#<appointmentDate>#<appointmentTime>` |
| `status` | `S` (String) | — | Enum: `BOOKED` \| `CONFIRMED` \| `COMPLETED` \| `CANCELLED` |
| `idProofKey` | `S` (String \| Null) | — | S3 object key for patient ID proof (e.g., `id-proofs/apt_01J/aadhaar.pdf`) |
| `prescriptionKey` | `S` (String \| Null) | — | S3 object key for doctor prescription (e.g., `prescriptions/apt_01J/rx.pdf`) |
| `createdAt` | `S` (String) | — | ISO-8601 UTC timestamp |
| `updatedAt` | `S` (String) | — | ISO-8601 UTC timestamp |

#### Global Secondary Indexes (`MediSlot_Appointments`)

| Index Name | Partition Key | Sort Key | Projection | Access Pattern |
| :--- | :--- | :--- | :--- | :--- |
| `patient-index` | `patientId` (`S`) | `appointmentDate` (`S`) | `ALL` | Patient dashboard: list own appointments ordered by date |
| `doctor-date-index` | `doctorId` (`S`) | `appointmentDate` (`S`) | `ALL` | Doctor dashboard & slot availability check for a date |
| `date-index` | `appointmentDate` (`S`) | `appointmentTime` (`S`) | `ALL` | Admin dashboard: clinic-wide daily schedule |

#### Example Item (`MediSlot_Appointments`)

```json
{
  "appointmentId": "apt_20261208_001",
  "patientId": "usr_pat_204",
  "patientName": "Rohan Sharma",
  "doctorId": "usr_doc_101",
  "appointmentDate": "2026-12-08",
  "appointmentTime": "10:30",
  "slotKey": "usr_doc_101#2026-12-08#10:30",
  "status": "CONFIRMED",
  "idProofKey": "id-proofs/apt_20261208_001/id-card.png",
  "prescriptionKey": null,
  "createdAt": "2026-12-07T05:40:00.000Z",
  "updatedAt": "2026-12-07T05:45:00.000Z"
}
```

---

### 2.3 `MediSlot_SlotLocks` (Unique Slot Reservation Table)

DynamoDB does **not** support unique constraints on Global Secondary Indexes (GSIs are eventually consistent and allow duplicate keys). To guarantee that at most one active appointment holds a given `(doctorId, appointmentDate, appointmentTime)` tuple, we maintain a dedicated lock table keyed directly by `slotKey`.

| Attribute | Type | Key | Description |
| :--- | :--- | :--- | :--- |
| `slotKey` | `S` (String) | **PK** (Partition Key) | `<doctorId>#<appointmentDate>#<appointmentTime>` |
| `appointmentId` | `S` (String) | — | Owning appointment ID |
| `doctorId` | `S` (String) | — | Doctor's `userId` |
| `patientId` | `S` (String) | — | Patient's `userId` |
| `appointmentDate` | `S` (String) | — | `YYYY-MM-DD` |
| `appointmentTime` | `S` (String) | — | `HH:MM` |
| `createdAt` | `S` (String) | — | Lock acquisition timestamp |

#### Example Item (`MediSlot_SlotLocks`)

```json
{
  "slotKey": "usr_doc_101#2026-12-08#10:30",
  "appointmentId": "apt_20261208_001",
  "doctorId": "usr_doc_101",
  "patientId": "usr_pat_204",
  "appointmentDate": "2026-12-08",
  "appointmentTime": "10:30",
  "createdAt": "2026-12-07T05:40:00.000Z"
}
```

---

## 3. Slot Reservation & Concurrency Control

### 3.1 Why Conditional Writes + Transactions Are Required

A naive `Query` (check if slot is free) followed by `PutItem` introduces a **Time-of-Check to Time-of-Use (TOCTOU)** race condition:

1. Patient A queries `doctor-date-index` for `10:30` -> sees it is free.
2. Patient B queries `doctor-date-index` 5 ms later -> also sees it is free.
3. Both Lambda invocations execute `PutItem` with distinct `appointmentId`s (`apt_A` and `apt_B`).
4. Both succeed, resulting in a **double-booked doctor**.

### 3.2 Atomic Booking via `TransactWriteItems`

Every appointment creation runs a single `TransactWriteItems` call across `MediSlot_SlotLocks` and `MediSlot_Appointments`:

```ts
// Pseudocode for Hour 2 Lambda handler (AWS SDK v3 DynamoDBDocumentClient)
const slotKey = `${doctorId}#${appointmentDate}#${appointmentTime}`;

await ddb.send(
  new TransactWriteCommand({
    TransactItems: [
      {
        Put: {
          TableName: "MediSlot_SlotLocks",
          Item: {
            slotKey,
            appointmentId,
            doctorId,
            patientId,
            appointmentDate,
            appointmentTime,
            createdAt: now,
          },
          ConditionExpression: "attribute_not_exists(slotKey)",
        },
      },
      {
        Put: {
          TableName: "MediSlot_Appointments",
          Item: {
            appointmentId,
            patientId,
            patientName,
            doctorId,
            appointmentDate,
            appointmentTime,
            slotKey,
            status: "BOOKED",
            idProofKey: idProofKey ?? null,
            prescriptionKey: null,
            createdAt: now,
            updatedAt: now,
          },
          ConditionExpression: "attribute_not_exists(appointmentId)",
        },
      },
    ],
  })
);
```

#### What Happens During Simultaneous Requests?

- DynamoDB executes `TransactWriteItems` with **serializable isolation** at the storage-node coordinator level.
- If Patient A and Patient B submit the exact same `slotKey` (`usr_doc_101#2026-12-08#10:30`) at the same millisecond:
  - **Transaction 1** acquires the lock item because `attribute_not_exists(slotKey)` evaluates to `true`, and writes both the lock and the appointment atomically.
  - **Transaction 2** evaluates `attribute_not_exists(slotKey)` -> `false`, so DynamoDB aborts the entire transaction with `TransactionCanceledException` (`CancellationReasons[0].Code === "ConditionalCheckFailed"`).
  - Neither partial appointment nor orphaned lock is created.
  - The Lambda handler catches `TransactionCanceledException` and returns **HTTP `409 Conflict`** (`"This time slot is already reserved. Please choose another slot."`).

---

### 3.3 Rescheduling an Appointment (Atomic Slot Swap)

When editing an appointment to a different doctor, date, or time, we must release the old lock and claim the new lock **in one atomic transaction** so a failed swap never leaves the patient without a slot or with two locks:

```ts
await ddb.send(
  new TransactWriteCommand({
    TransactItems: [
      {
        Delete: {
          TableName: "MediSlot_SlotLocks",
          Key: { slotKey: oldSlotKey },
          ConditionExpression: "appointmentId = :appointmentId",
          ExpressionAttributeValues: { ":appointmentId": appointmentId },
        },
      },
      {
        Put: {
          TableName: "MediSlot_SlotLocks",
          Item: {
            slotKey: newSlotKey,
            appointmentId,
            doctorId: newDoctorId,
            patientId,
            appointmentDate: newDate,
            appointmentTime: newTime,
            createdAt: now,
          },
          ConditionExpression: "attribute_not_exists(slotKey)",
        },
      },
      {
        Update: {
          TableName: "MediSlot_Appointments",
          Key: { appointmentId },
          UpdateExpression:
            "SET doctorId = :doc, appointmentDate = :dt, appointmentTime = :tm, slotKey = :sk, updatedAt = :now",
          ConditionExpression:
            "attribute_exists(appointmentId) AND #status IN (:pending, :confirmed)",
          ExpressionAttributeNames: { "#status": "status" },
          ExpressionAttributeValues: {
            ":doc": newDoctorId,
            ":dt": newDate,
            ":tm": newTime,
            ":sk": newSlotKey,
            ":now": now,
            ":pending": "BOOKED",
            ":confirmed": "CONFIRMED",
          },
        },
      },
    ],
  })
);
```

- If `newSlotKey` is already taken, the `Put` condition fails, the `Delete` on `oldSlotKey` is rolled back automatically, and the original appointment remains untouched.

---

### 3.4 Cancelling an Appointment (Releasing the Slot)

Cancelling an appointment marks its status as `CANCELLED` in `MediSlot_Appointments` (preserving audit history) while deleting its row from `MediSlot_SlotLocks` so another patient can book that slot:

```ts
await ddb.send(
  new TransactWriteCommand({
    TransactItems: [
      {
        Update: {
          TableName: "MediSlot_Appointments",
          Key: { appointmentId },
          UpdateExpression: "SET #status = :cancelled, updatedAt = :now",
          ConditionExpression:
            "attribute_exists(appointmentId) AND #status IN (:pending, :confirmed)",
          ExpressionAttributeNames: { "#status": "status" },
          ExpressionAttributeValues: {
            ":cancelled": "CANCELLED",
            ":now": now,
            ":pending": "BOOKED",
            ":confirmed": "CONFIRMED",
          },
        },
      },
      {
        Delete: {
          TableName: "MediSlot_SlotLocks",
          Key: { slotKey },
          ConditionExpression: "appointmentId = :appointmentId",
          ExpressionAttributeValues: { ":appointmentId": appointmentId },
        },
      },
    ],
  })
);
```

---

## 4. Amazon S3 Key Convention (Planned Hour 2)

Documents are uploaded directly from the browser via short-lived S3 Presigned `PUT` URLs and viewed via Presigned `GET` URLs:

- **Patient ID Proof (`idProofKey`):** `id-proofs/{appointmentId}/{sanitizedFilename}`
- **Doctor Prescription (`prescriptionKey`):** `prescriptions/{appointmentId}/{sanitizedFilename}`

Only the S3 object keys are persisted in `MediSlot_Appointments`. Bucket public access remains **blocked** at all times.
