import { describe, expect, it } from "vitest";
import { filterAppointments, getTotalPages, paginate } from "./appointmentFilters";
import type { Appointment } from "@/types/medislot";

const records: Appointment[] = Array.from({ length: 200 }, (_, index) => ({
  appointmentId: `apt-${index + 1}`,
  patientId: `patient-${index % 2}`,
  patientName: index === 44 ? "Asha Patel" : `Patient ${index + 1}`,
  doctorId: "doctor-1",
  appointmentDate: index < 100 ? "2026-12-10" : "2026-12-11",
  appointmentTime: "09:00",
  slotKey: `doctor-1#${index}`,
  status: index % 2 ? "CONFIRMED" : "BOOKED",
  idProofKey: null,
  prescriptionKey: null,
  createdAt: "",
  updatedAt: "",
}));

describe("appointment dashboard filters & pagination", () => {
  it("paginates 200 records in stable groups of ten", () => {
    expect(getTotalPages(records.length, 10)).toBe(20);
    expect(paginate(records, 1)).toHaveLength(10);
    expect(paginate(records, 1)[0]?.appointmentId).toBe("apt-1");
    expect(paginate(records, 2)).toHaveLength(10);
    expect(paginate(records, 2)[0]?.appointmentId).toBe("apt-11");
    expect(paginate(records, 20)).toHaveLength(10);
    expect(paginate(records, 20)[9]?.appointmentId).toBe("apt-200");
  });

  it("combines search, status and date filters and supports empty results", () => {
    expect(filterAppointments(records, "Asha", "BOOKED", "2026-12-10")).toHaveLength(1);
    expect(filterAppointments(records, "Asha", "CONFIRMED", "2026-12-10")).toHaveLength(0);
    expect(filterAppointments(records, "missing", "ALL")).toHaveLength(0);
  });
});
