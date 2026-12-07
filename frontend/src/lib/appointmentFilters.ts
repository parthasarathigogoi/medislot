import type { Appointment, AppointmentStatus } from "@/types/medislot";

export function filterAppointments(
  items: Appointment[],
  search: string,
  status: "ALL" | AppointmentStatus,
  date = ""
): Appointment[] {
  const needle = search.trim().toLowerCase();
  return items.filter(
    (item) =>
      (status === "ALL" || item.status === status) &&
      (!date || item.appointmentDate === date) &&
      (!needle ||
        [item.patientName ?? "", item.appointmentId, item.doctorId].some(
          (value) => value.toLowerCase().includes(needle)
        ))
  );
}

export function paginate<T>(items: T[], page: number, pageSize = 10): T[] {
  const safePage = Math.max(1, Math.floor(page));
  const safeSize = Math.max(1, Math.floor(pageSize));
  const start = (safePage - 1) * safeSize;
  return items.slice(start, start + safeSize);
}

export function getTotalPages(totalItems: number, pageSize = 10): number {
  if (totalItems <= 0) return 1;
  return Math.ceil(totalItems / Math.max(1, pageSize));
}
