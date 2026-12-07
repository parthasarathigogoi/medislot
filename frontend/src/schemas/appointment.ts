import { z } from "zod";
import type { UserRole } from "@/types/medislot";

export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
export const ID_PROOF_MIME_TYPES = ["application/pdf", "image/jpeg"] as const;
export const PRESCRIPTION_MIME_TYPES = ["application/pdf"] as const;

export function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

export function getTodayDateString(now = new Date()): string {
  const ist = new Date(now.getTime() + 330 * 60 * 1000);
  return ist.toISOString().slice(0, 10);
}

export function isNotPastDate(value: string, now = new Date()): boolean {
  return isCalendarDate(value) && value >= getTodayDateString(now);
}

export function validateIdProofFile(
  file: Pick<File, "name" | "type" | "size">
): string | null {
  const lower = file.name.toLowerCase();
  const validMime =
    file.type === "application/pdf" || file.type === "image/jpeg";
  const validExt =
    (file.type === "application/pdf" && lower.endsWith(".pdf")) ||
    (file.type === "image/jpeg" &&
      (lower.endsWith(".jpg") || lower.endsWith(".jpeg")));

  if (!validMime || !validExt) {
    return "ID proof must be a PDF or JPG/JPEG file.";
  }
  if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
    return "ID proof must be 2 MB or smaller.";
  }
  return null;
}

export function validatePrescriptionFile(
  file: Pick<File, "name" | "type" | "size">
): string | null {
  const lower = file.name.toLowerCase();
  if (file.type !== "application/pdf" || !lower.endsWith(".pdf")) {
    return "Prescription must be a PDF file.";
  }
  if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
    return "Prescription must be 2 MB or smaller.";
  }
  return null;
}

const phoneSchema = z
  .string()
  .trim()
  .regex(/^\+?[0-9]{10,15}$/, "Enter a valid phone number (10-15 digits)");

const strongPasswordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(128, "Password is too long")
  .regex(
    /^(?=.*[A-Za-z])(?=.*\d).+$/,
    "Password must include at least one letter and one number"
  );

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Email address is required")
    .email("Enter a valid email address"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128, "Password is too long"),
});

export type LoginFormValues = z.infer<typeof loginSchema>;

export const registerSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Full name must be at least 2 characters")
      .max(80, "Full name is too long"),
    email: z
      .string()
      .trim()
      .min(1, "Email address is required")
      .email("Enter a valid email address"),
    phone: phoneSchema,
    password: strongPasswordSchema,
    confirmPassword: z
      .string()
      .min(1, "Please confirm your password")
      .max(128, "Password is too long"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export type RegisterFormValues = z.infer<typeof registerSchema>;

export const registerDoctorSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Full name must be at least 2 characters")
      .max(80, "Full name is too long"),
    email: z
      .string()
      .trim()
      .min(1, "Email address is required")
      .email("Enter a valid email address"),
    phone: phoneSchema,
    medicalRegistrationNumber: z
      .string()
      .trim()
      .min(4, "Medical registration number must be at least 4 characters")
      .max(60, "Medical registration number is too long")
      .regex(
        /^[A-Za-z0-9/_-]+$/,
        "Medical registration number may only contain letters, numbers, -, _, /"
      ),
    qualification: z
      .string()
      .trim()
      .min(2, "Qualification is required")
      .max(100, "Qualification is too long"),
    specialization: z
      .string()
      .trim()
      .min(2, "Specialization is required")
      .max(100, "Specialization is too long"),
    yearsOfExperience: z
      .number({ error: "Enter valid years of experience" })
      .int("Years of experience must be a whole number")
      .min(0, "Years of experience cannot be negative")
      .max(70, "Years of experience cannot exceed 70"),
    password: strongPasswordSchema,
    confirmPassword: z
      .string()
      .min(1, "Please confirm your password")
      .max(128, "Password is too long"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export type RegisterDoctorFormValues = z.infer<typeof registerDoctorSchema>;

export function getPostLoginRoute(role: UserRole): string {
  switch (role) {
    case "ADMIN":
      return "/admin";
    case "DOCTOR":
      return "/doctor";
    case "PATIENT":
    default:
      return "/dashboard";
  }
}

export const appointmentFormSchema = z.object({
  patientName: z
    .string()
    .trim()
    .min(2, "Patient name must be at least 2 characters")
    .max(80, "Patient name is too long"),
  doctorId: z.string().min(1, "Please select a doctor"),
  appointmentDate: z
    .string()
    .refine(isCalendarDate, "Select a valid calendar date (YYYY-MM-DD)"),
  appointmentTime: z
    .string()
    .regex(
      /^([01]\d|2[0-3]):[0-5]\d$/,
      "Select a valid 24-hour time slot (HH:MM)"
    ),
  status: z.enum(["BOOKED", "CONFIRMED", "COMPLETED", "CANCELLED"]),
  idProofKey: z.string().trim().max(200).optional(),
  prescriptionKey: z.string().trim().max(200).optional(),
});

export type AppointmentFormValues = z.infer<typeof appointmentFormSchema>;
