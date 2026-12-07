# MediSlot – UI Paper Sketches & Wireframes

All screens follow a clean, accessible healthcare aesthetic (cool teal/blue medical primary palette, crisp white cards, slate typography, clear status badges) and adapt cleanly across desktop, tablet, and mobile viewports.

---

## 1. Login Page (`/login`)

### Desktop Wireframe

```text
+------------------------------------------------------------------------------+
|  [ + ] MediSlot                                     Clinic Appointment Portal |
+------------------------------------------------------------------------------+
|                                                                              |
|        +----------------------------+   +----------------------------------+ |
|        |  Trusted Care, Zero Wait   |   |  Sign in to MediSlot             | |
|        |                            |   |  Enter your account credentials  | |
|        |  * Instant slot booking    |   |                                  | |
|        |  * Conflict-free schedules |   |  Email Address                   | |
|        |  * Digital ID & Rx vault   |   |  [ patient@medislot.in         ] | |
|        |                            |   |                                  | |
|        |  Region: ap-south-1        |   |  Password                        | |
|        |  Roles: Patient / Doctor / |   |  [ ****************      (eye) ] | |
|        |         Admin              |   |                                  | |
|        +----------------------------+   |  Role Preview (Demo Mode):       | |
|                                         |  (o) Patient ( ) Doctor ( )Admin | |
|                                         |                                  | |
|                                         |  [        Sign In ->          ]  | |
|                                         |                                  | |
|                                         |  Quick Demo Accounts:            | |
|                                         |  [Patient]  [Doctor]  [Admin]   | |
|                                         +----------------------------------+ |
|                                                                              |
+------------------------------------------------------------------------------+
```

### Mobile Wireframe (`< 768px`)

```text
+-----------------------------------+
|  [ + ] MediSlot                   |
+-----------------------------------+
|  Sign in to MediSlot              |
|  Email                            |
|  [ patient@medislot.in          ] |
|  Password                         |
|  [ ****************       (eye) ] |
|  Role (Demo Preview)              |
|  [ Patient v ]                    |
|  [          Sign In ->          ] |
|  Quick Demo: [Pat] [Doc] [Admin]  |
+-----------------------------------+
```

### Interaction Notes
- Form validated client-side with **Zod** (`email` format, non-empty `password` >= 6 chars).
- Inline error banner for invalid credentials or validation failures.
- Quick demo switcher allows testing Patient, Doctor, and Admin dashboards before AWS Cognito/Lambda auth is wired in Hour 2.

---

## 2. Dashboard Page (`/dashboard`)

### Shared Shell (Navbar + Collapsible Sidebar + Main Content)

```text
+------------------------------------------------------------------------------+
| [Menu]  [ + ] MediSlot      Role: [PATIENT | DOCTOR | ADMIN]   [Dr. Rao v]   |
+-------------------+----------------------------------------------------------+
|  SIDEBAR          |  MAIN CONTENT                                            |
|                   |                                                          |
|  > Dashboard      |  Welcome back, <User Name>              [+ Book Slot]    |
|  > Appointments   |  Subtitle tailored to user role                          |
|  > Schedule       |                                                          |
|                   |  +------------+ +------------+ +------------+ +--------+ |
|  ---------------  |  | Total      | | Pending    | | Confirmed  | |Done    | |
|  Account          |  |     12     | |     3      | |     6      | |   3    | |
|  Profile & Role   |  +------------+ +------------+ +------------+ +--------+ |
|  Sign Out         |                                                          |
|                   |  Filters: [ Search... ] [ Status v ] [ Date Picker ]     |
|                   |  +----------------------------------------------------+  |
|                   |  | AppointmentTable                                   |  |
|                   |  | ID | Patient | Doctor | Date/Time | Status | Acts  |  |
|                   |  |----------------------------------------------------|  |
|                   |  | .. | ...     | ...    | ...       | [CONF] | Edit  |  |
|                   |  +----------------------------------------------------+  |
+-------------------+----------------------------------------------------------+
```

### Role-Specific Dashboard Differences

#### A. Patient Dashboard (`role = PATIENT`)
- **Primary CTA:** Prominent `+ Book Appointment` button in header.
- **KPI Cards:** `Upcoming Visits`, `Pending Approval`, `Confirmed`, `Completed`.
- **Table Scope:** Shows **only** appointments where `patientId === currentUser.userId`.
- **Columns Shown:** Doctor Name, Date & Time, Status Badge, ID Proof (`Uploaded` / `Upload`), Prescription (`Download Rx` if completed), Actions (`Reschedule`, `Cancel`).
- **Restricted Actions:** Cannot confirm or mark an appointment `COMPLETED`, and cannot upload prescriptions.

#### B. Doctor Dashboard (`role = DOCTOR`)
- **Primary CTA:** `Today's Queue` quick filter toggle (`2026-12-08`) + `+ Add Walk-In Slot`.
- **KPI Cards:** `Today's Patients`, `Awaiting Confirmation`, `Confirmed Today`, `Completed Visits`.
- **Table Scope:** Shows **only** appointments assigned to `doctorId === currentUser.userId`.
- **Columns Shown:** Patient Name, Date & Time, Status Badge, Patient ID Proof (`View`), Prescription (`Upload Rx` / `Attached`), Actions (`Confirm`, `Complete`, `Edit`).
- **Role-Specific Panel:** Next patient card highlighting the earliest upcoming `CONFIRMED` appointment and quick status transition buttons.

#### C. Admin Dashboard (`role = ADMIN`)
- **Primary CTA:** `+ Schedule Appointment` + `Doctor Filter` dropdown (`All Doctors` / specific doctor).
- **KPI Cards:** `Total Clinic Bookings`, `Active Doctors`, `Pending Triage`, `Cancellation Rate`.
- **Table Scope:** Shows **all** clinic appointments across all doctors and patients.
- **Columns Shown:** Appointment ID, Patient Name, Assigned Doctor, Date & Time (`slotKey` indicator), Status Badge, Attachments (`ID` + `Rx`), Actions (`Confirm`, `Edit / Reassign`, `Cancel`).
- **Role-Specific Panel:** Doctor slot utilization summary bar showing booked vs. open slots per doctor for the selected date.

---

## 3. Add / Edit Appointment Page (`/appointments`)

### Desktop Wireframe

```text
+------------------------------------------------------------------------------+
| [Menu]  [ + ] MediSlot      Role: [PATIENT | DOCTOR | ADMIN]   [Rohan S. v]  |
+-------------------+----------------------------------------------------------+
|  SIDEBAR          |  APPOINTMENTS MANAGEMENT                                 |
|                   |                                                          |
|    Dashboard      |  Add / Edit Appointment                 [New] [Edit #..] |
|  > Appointments   |                                                          |
|                   |  +-------------------------+ +-------------------------+ |
|                   |  | AppointmentForm         | | Slot Availability Guide | |
|                   |  |                         | |                         | |
|                   |  | Patient Name            | | Dr. Ananya Rao          | |
|                   |  | [ Rohan Sharma        ] | | Date: 2026-12-08        | |
|                   |  |                         | |                         | |
|                   |  | Select Doctor           | | [09:00 Free] [09:30 Bkd]| |
|                   |  | [ Dr. Ananya Rao    v ] | | [10:00 Free] [10:30 Sel]| |
|                   |  |                         | | [11:00 Free] [11:30 Bkd]| |
|                   |  | Appointment Date        | | [14:00 Free] [14:30 Free| |
|                   |  | [ 2026-12-08          ] | |                         | |
|                   |  |                         | | Note: Booked slots are  | |
|                   |  | Time Slot               | | locked atomically via   | |
|                   |  | [ 10:30             v ] | | DynamoDB TransactWrite  | |
|                   |  |                         | +-------------------------+ |
|                   |  | Status (Doctor/Admin)   |                             |
|                   |  | [ CONFIRMED         v ] | +-------------------------+ |
|                   |  |                         | | Attachments (S3 Keys)   | |
|                   |  | ID Proof File / Key     | | ID Proof: [Upload PDF]  | |
|                   |  | [ id-proof.pdf        ] | | Rx File:  [Doctor Only] | |
|                   |  |                         | +-------------------------+ |
|                   |  | [Save Appointment] [Clr]|                             |
|                   |  +-------------------------+                             |
|                   |                                                          |
|                   |  Existing Appointments (Click Edit to load into form)    |
|                   |  +----------------------------------------------------+  |
|                   |  | AppointmentTable (compact edit-ready view)         |  |
|                   |  +----------------------------------------------------+  |
+-------------------+----------------------------------------------------------+
```

### Validation & UX Rules
- Validated via **Zod**:
  - `patientName` (min 2 chars)
  - `doctorId` (required)
  - `appointmentDate` (`YYYY-MM-DD`, cannot be empty)
  - `appointmentTime` (`HH:MM` from clinic slot list `09:00`–`17:30`)
  - `status` (`PENDING` | `CONFIRMED` | `COMPLETED` | `CANCELLED`)
- **Double-booking prevention in UI + Backend:**
  - Booked time slots for the selected `(doctorId, appointmentDate)` are visually marked **Booked** and disabled in the slot picker (while keeping the currently edited appointment's own slot selectable).
  - Final uniqueness enforcement remains in DynamoDB `TransactWriteItems` (`MediSlot_SlotLocks`).
- **Role-based form controls:**
  - Patients can create/reschedule their own appointments and attach `idProofKey`; status stays `PENDING` on creation.
  - Doctors and Admins can update `status` (`CONFIRMED`, `COMPLETED`, `CANCELLED`) and attach `prescriptionKey`.
