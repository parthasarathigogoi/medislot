import { describe, expect, it } from "vitest";
import {
  appointmentFormSchema,
  getPostLoginRoute,
  isCalendarDate,
  isNotPastDate,
  loginSchema,
  MAX_UPLOAD_BYTES,
  registerDoctorSchema,
  registerSchema,
  validateIdProofFile,
  validatePrescriptionFile,
} from "./appointment";
import { isJwtExpired } from "@/lib/session";

describe("frontend validation schemas", () => {
  it("validates login credentials with 8+ char password", () => {
    expect(
      loginSchema.safeParse({
        email: "patient@medislot.in",
        password: "Password123",
      }).success
    ).toBe(true);
    expect(
      loginSchema.safeParse({
        email: "patient@medislot.in",
        password: "short",
      }).success
    ).toBe(false);
    expect(
      loginSchema.safeParse({
        email: "not-an-email",
        password: "Password123",
      }).success
    ).toBe(false);
  });

  it("rejects impossible calendar dates, past dates, and invalid times", () => {
    expect(isCalendarDate("2026-02-30")).toBe(false);
    expect(isCalendarDate("2026-12-10")).toBe(true);
    expect(isNotPastDate("2020-01-01", new Date("2026-12-07T08:00:00Z"))).toBe(
      false
    );
    expect(isNotPastDate("2026-12-07", new Date("2026-12-07T08:00:00Z"))).toBe(
      true
    );

    expect(
      appointmentFormSchema.safeParse({
        patientName: "Asha Patel",
        doctorId: "doc_1",
        appointmentDate: "2026-02-30",
        appointmentTime: "10:00",
        status: "BOOKED",
      }).success
    ).toBe(false);

    expect(
      appointmentFormSchema.safeParse({
        patientName: "Asha Patel",
        doctorId: "doc_1",
        appointmentDate: "2026-12-10",
        appointmentTime: "25:99",
        status: "BOOKED",
      }).success
    ).toBe(false);
  });

  it("validates ID proof and prescription upload rules", () => {
    expect(
      validateIdProofFile({
        name: "aadhaar.pdf",
        type: "application/pdf",
        size: MAX_UPLOAD_BYTES,
      })
    ).toBeNull();
    expect(
      validateIdProofFile({
        name: "photo.jpeg",
        type: "image/jpeg",
        size: 1024,
      })
    ).toBeNull();
    expect(
      validateIdProofFile({
        name: "id.png",
        type: "image/png",
        size: 1024,
      })
    ).not.toBeNull();
    expect(
      validateIdProofFile({
        name: "big.pdf",
        type: "application/pdf",
        size: MAX_UPLOAD_BYTES + 1,
      })
    ).not.toBeNull();

    expect(
      validatePrescriptionFile({
        name: "rx.pdf",
        type: "application/pdf",
        size: 4096,
      })
    ).toBeNull();
    expect(
      validatePrescriptionFile({
        name: "rx.jpg",
        type: "image/jpeg",
        size: 4096,
      })
    ).not.toBeNull();
  });

  it("detects expired and malformed JWT tokens client-side", () => {
    const futureExp = Math.floor(Date.now() / 1000) + 3600;
    const pastExp = Math.floor(Date.now() / 1000) - 60;
    const encode = (obj: object) =>
      Buffer.from(JSON.stringify(obj)).toString("base64url");

    expect(isJwtExpired(`h.${encode({ exp: futureExp })}.s`)).toBe(false);
    expect(isJwtExpired(`h.${encode({ exp: pastExp })}.s`)).toBe(true);
    expect(isJwtExpired("malformed")).toBe(true);
  });

  it("validates patient and doctor registration form rules and role routing", () => {
    expect(
      registerSchema.safeParse({
        name: "Asha Patel",
        email: "asha@medislot.in",
        phone: "+919800000001",
        password: "PatientPass123",
        confirmPassword: "PatientPass123",
      }).success
    ).toBe(true);

    expect(
      registerSchema.safeParse({
        name: "Asha Patel",
        email: "asha@medislot.in",
        password: "PatientPass123",
        confirmPassword: "PatientPass123",
      }).success
    ).toBe(false);

    expect(
      registerDoctorSchema.safeParse({
        name: "Dr. Ananya Rao",
        email: "ananya@medislot.in",
        phone: "+919800000002",
        medicalRegistrationNumber: "MCI-2026-1001",
        qualification: "MBBS, MD",
        specialization: "Cardiology",
        yearsOfExperience: 8,
        password: "DoctorPass123",
        confirmPassword: "DoctorPass123",
      }).success
    ).toBe(true);

    expect(
      registerDoctorSchema.safeParse({
        name: "Dr. Ananya Rao",
        email: "ananya@medislot.in",
        medicalRegistrationNumber: "MCI-2026-1002",
        qualification: "MBBS, MD",
        specialization: "Cardiology",
        yearsOfExperience: 8,
        password: "DoctorPass123",
        confirmPassword: "DoctorPass123",
      }).success
    ).toBe(false);

    // Invalid doctor registration (negative experience / missing MRN)
    expect(
      registerDoctorSchema.safeParse({
        name: "Dr. Ananya Rao",
        email: "ananya@medislot.in",
        phone: "+919800000002",
        medicalRegistrationNumber: "1",
        qualification: "MBBS",
        specialization: "Cardiology",
        yearsOfExperience: -1,
        password: "DoctorPass123",
        confirmPassword: "DoctorPass123",
      }).success
    ).toBe(false);

    // Weak password (no digits)
    expect(
      registerSchema.safeParse({
        name: "Asha Patel",
        email: "asha@medislot.in",
        phone: "+919800000001",
        password: "OnlyLettersPassword",
        confirmPassword: "OnlyLettersPassword",
      }).success
    ).toBe(false);

    // Mismatched confirm password
    expect(
      registerSchema.safeParse({
        name: "Asha Patel",
        email: "asha@medislot.in",
        phone: "+919800000001",
        password: "PatientPass123",
        confirmPassword: "OtherPass123",
      }).success
    ).toBe(false);

    expect(getPostLoginRoute("PATIENT")).toBe("/dashboard");
    expect(getPostLoginRoute("DOCTOR")).toBe("/doctor");
    expect(getPostLoginRoute("ADMIN")).toBe("/admin");
  });
});
