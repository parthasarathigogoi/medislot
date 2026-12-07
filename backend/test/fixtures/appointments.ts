export interface TestAppointmentRecord {
  appointmentId: string;
  patientId: string;
  patientName: string;
  doctorId: string;
  appointmentDate: string;
  appointmentTime: string;
  slotKey: string;
  status: "BOOKED" | "CONFIRMED" | "COMPLETED" | "CANCELLED";
  reason: string | null;
  idProofKey: string | null;
  prescriptionKey: string | null;
  createdAt: string;
  updatedAt: string;
}

const STATUSES: TestAppointmentRecord["status"][] = [
  "BOOKED",
  "CONFIRMED",
  "COMPLETED",
  "CANCELLED",
];

/**
 * Repeatable test fixture generator for 200 appointment records (non-production).
 */
export function build200TestAppointments(
  doctorId = "doc_1",
  patientPrefix = "pat"
): TestAppointmentRecord[] {
  return Array.from({ length: 200 }, (_, index) => {
    const seq = index + 1;
    const day = index < 100 ? "2026-12-20" : "2026-12-21";
    const hour = 9 + Math.floor((index % 16) / 2);
    const minute = index % 2 === 0 ? "00" : "30";
    const appointmentTime = `${String(hour).padStart(2, "0")}:${minute}`;
    const appointmentId = `apt_test_${String(seq).padStart(3, "0")}`;
    const patientId = `${patientPrefix}_${(index % 20) + 1}`;
    const patientName =
      seq === 45
        ? "Asha Patel"
        : seq === 145
          ? "Vikram Sen"
          : `Test Patient ${String(seq).padStart(3, "0")}`;

    return {
      appointmentId,
      patientId,
      patientName,
      doctorId,
      appointmentDate: day,
      appointmentTime,
      slotKey: `${doctorId}#${day}#${appointmentTime}#${seq}`,
      status: STATUSES[index % STATUSES.length],
      reason: `Checkup #${seq}`,
      idProofKey: null,
      prescriptionKey: null,
      createdAt: "2026-12-07T06:00:00.000Z",
      updatedAt: "2026-12-07T06:00:00.000Z",
    };
  });
}
