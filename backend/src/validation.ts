import { z } from "zod";

export const MAX_ID_PROOF_BYTES = 2 * 1024 * 1024;
export const MAX_PRESCRIPTION_BYTES = 2 * 1024 * 1024;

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
  // Clinic operates in ap-south-1 (IST = UTC+05:30).
  const ist = new Date(now.getTime() + 330 * 60 * 1000);
  return ist.toISOString().slice(0, 10);
}

export function isNotPastDate(value: string, now = new Date()): boolean {
  return isCalendarDate(value) && value >= getTodayDateString(now);
}

export const appointmentDateSchema = z
  .string()
  .refine(isCalendarDate, "Use a real date in YYYY-MM-DD format");

export const appointmentTimeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a valid 24-hour time");

function hasSafeFilename(filename: string): boolean {
  return (
    filename !== "." &&
    filename !== ".." &&
    !filename.includes("..") &&
    /^[A-Za-z0-9._-]+$/.test(filename)
  );
}

export const uploadSchema = z.object({
  filename: z
    .string()
    .min(1)
    .max(160)
    .refine(hasSafeFilename, "Invalid filename"),
  contentType: z.string().max(100),
  size: z.number().int().positive().max(MAX_ID_PROOF_BYTES),
});

export const idProofUploadSchema = uploadSchema
  .refine(
    ({ contentType }) =>
      contentType === "application/pdf" || contentType === "image/jpeg",
    { message: "ID proof must be a PDF or JPEG", path: ["contentType"] }
  )
  .refine(
    ({ filename }) => {
      const lower = filename.toLowerCase();
      return (
        lower.endsWith(".pdf") ||
        lower.endsWith(".jpg") ||
        lower.endsWith(".jpeg")
      );
    },
    { message: "Filename extension must be .pdf, .jpg, or .jpeg", path: ["filename"] }
  );

export const prescriptionUploadSchema = uploadSchema
  .refine(
    ({ size }) => size <= MAX_PRESCRIPTION_BYTES,
    { message: "Prescription exceeds 2 MB limit", path: ["size"] }
  )
  .refine(
    ({ contentType }) => contentType === "application/pdf",
    { message: "Prescription must be a PDF", path: ["contentType"] }
  )
  .refine(
    ({ filename }) => filename.toLowerCase().endsWith(".pdf"),
    { message: "Prescription filename must end with .pdf", path: ["filename"] }
  );

export const statusTransitions = {
  BOOKED: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["COMPLETED", "CANCELLED"],
  COMPLETED: [],
  CANCELLED: [],
} as const;

export type AppointmentStatus = keyof typeof statusTransitions;

export function canTransition(
  from: AppointmentStatus,
  to: AppointmentStatus
): boolean {
  return statusTransitions[from].includes(to as never);
}
