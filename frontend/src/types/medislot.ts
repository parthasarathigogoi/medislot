export type UserRole = "PATIENT" | "DOCTOR" | "ADMIN";

export type AccountStatus =
  | "ACTIVE"
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "REJECTED";

export type AppointmentStatus =
  | "BOOKED"
  | "CONFIRMED"
  | "COMPLETED"
  | "CANCELLED";

export interface User {
  userId: string;
  name: string;
  email: string;
  role: UserRole;
  accountStatus?: AccountStatus;
  phone?: string;
  mobile: string;
  specialty?: string;
  specialization?: string;
  qualification?: string;
  medicalRegistrationNumber?: string;
  yearsOfExperience?: number;
  approvalNotes?: string | null;
  reviewedAt?: string;
  createdAt: string;
}

export interface Appointment {
  appointmentId: string;
  patientId: string;
  patientName: string;
  doctorId: string;
  appointmentDate: string; // YYYY-MM-DD
  appointmentTime: string; // HH:MM
  slotKey: string; // <doctorId>#<appointmentDate>#<appointmentTime>
  status: AppointmentStatus;
  idProofKey: string | null;
  prescriptionKey: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AppointmentInput {
  patientId?: string;
  patientName: string;
  doctorId: string;
  appointmentDate: string;
  appointmentTime: string;
  status: AppointmentStatus;
  idProofKey: string | null;
  prescriptionKey: string | null;
}
