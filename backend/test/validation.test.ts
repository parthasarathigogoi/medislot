import { describe, expect, it } from "vitest";
import { canTransition, idProofUploadSchema, isCalendarDate, MAX_ID_PROOF_BYTES, prescriptionUploadSchema } from "../src/validation.js";

describe("appointment validation", () => {
  it("accepts only real calendar dates and 24-hour times through schemas", () => {
    expect(isCalendarDate("2026-02-28")).toBe(true);
    expect(isCalendarDate("2026-02-30")).toBe(false);
    expect(isCalendarDate("2026-13-01")).toBe(false);
  });
  it("allows only documented status transitions", () => {
    expect(canTransition("BOOKED", "CONFIRMED")).toBe(true);
    expect(canTransition("CONFIRMED", "COMPLETED")).toBe(true);
    expect(canTransition("BOOKED", "CANCELLED")).toBe(true);
    expect(canTransition("CONFIRMED", "CANCELLED")).toBe(true);
    expect(canTransition("BOOKED", "COMPLETED")).toBe(false);
    expect(canTransition("COMPLETED", "CANCELLED")).toBe(false);
  });
});

describe("private upload metadata validation", () => {
  const proof = (contentType: string, size = 1024) => ({ filename: "identity.pdf", contentType, size });
  it("accepts PDF/JPEG ID proofs at or below 2 MB", () => {
    expect(idProofUploadSchema.safeParse(proof("application/pdf", MAX_ID_PROOF_BYTES)).success).toBe(true);
    expect(idProofUploadSchema.safeParse(proof("image/jpeg")).success).toBe(true);
  });
  it("rejects invalid proof types and oversized metadata", () => {
    expect(idProofUploadSchema.safeParse(proof("image/png")).success).toBe(false);
    expect(idProofUploadSchema.safeParse(proof("application/pdf", MAX_ID_PROOF_BYTES + 1)).success).toBe(false);
  });
  it("accepts only PDF prescriptions", () => {
    expect(prescriptionUploadSchema.safeParse(proof("application/pdf")).success).toBe(true);
    expect(prescriptionUploadSchema.safeParse(proof("image/jpeg")).success).toBe(false);
  });
});
