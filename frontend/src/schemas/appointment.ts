import { z } from "zod";

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Email address is required")
    .email("Enter a valid email address"),
  password: z
    .string()
    .min(6, "Password must be at least 6 characters"),
  role: z.enum(["PATIENT", "DOCTOR", "ADMIN"]),
});

export type LoginFormValues = z.infer<typeof loginSchema>;

export const appointmentFormSchema = z.object({
  patientName: z
    .string()
    .trim()
    .min(2, "Patient name must be at least 2 characters")
    .max(80, "Patient name is too long"),
  doctorId: z.string().min(1, "Please select a doctor"),
  appointmentDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Select a valid date (YYYY-MM-DD)"),
  appointmentTime: z
    .string()
    .regex(/^\d{2}:\d{2}$/, "Select a valid time slot (HH:MM)"),
  status: z.enum(["PENDING", "CONFIRMED", "COMPLETED", "CANCELLED"]),
  idProofKey: z.string().trim().max(200).optional(),
  prescriptionKey: z.string().trim().max(200).optional(),
});

export type AppointmentFormValues = z.infer<typeof appointmentFormSchema>;
