"use client";

import Link from "next/link";
import {
  Check,
  FileText,
  Pencil,
  Paperclip,
  X,
} from "lucide-react";
import { StatusBadge } from "@/components/StatusBadge";
import type { Appointment, AppointmentStatus, UserRole } from "@/types/medislot";

interface AppointmentTableProps {
  appointments: Appointment[];
  role: UserRole;
  getDoctorName: (doctorId: string) => string;
  onEdit?: (appointment: Appointment) => void;
  onStatusChange?: (appointmentId: string, status: AppointmentStatus) => void;
  emptyMessage?: string;
}

export function AppointmentTable({
  appointments,
  role,
  getDoctorName,
  onEdit,
  onStatusChange,
  emptyMessage = "No appointments match the current filters.",
}: AppointmentTableProps) {
  if (appointments.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
        <p className="text-sm font-medium text-slate-600">{emptyMessage}</p>
        <Link
          href="/appointments"
          className="mt-3 inline-flex items-center rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
        >
          Schedule an Appointment
        </Link>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
          <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3.5">Patient</th>
              <th className="px-4 py-3.5">Doctor</th>
              <th className="px-4 py-3.5">Date &amp; Time</th>
              <th className="px-4 py-3.5">Status</th>
              <th className="px-4 py-3.5">Documents</th>
              <th className="px-4 py-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {appointments.map((apt) => {
              const canConfirm =
                (role === "DOCTOR" || role === "ADMIN") &&
                apt.status === "PENDING";
              const canComplete =
                (role === "DOCTOR" || role === "ADMIN") &&
                apt.status === "CONFIRMED";
              const canCancel =
                apt.status === "PENDING" || apt.status === "CONFIRMED";

              return (
                <tr
                  key={apt.appointmentId}
                  className="transition hover:bg-slate-50/80"
                >
                  <td className="px-4 py-3.5">
                    <p className="font-semibold text-slate-900">
                      {apt.patientName}
                    </p>
                    <p className="font-mono text-[11px] text-slate-500">
                      {apt.appointmentId}
                    </p>
                  </td>
                  <td className="px-4 py-3.5 text-slate-700">
                    {getDoctorName(apt.doctorId)}
                  </td>
                  <td className="px-4 py-3.5">
                    <p className="font-medium text-slate-900">
                      {apt.appointmentDate}
                    </p>
                    <p className="text-xs text-slate-500">
                      {apt.appointmentTime} hrs
                    </p>
                  </td>
                  <td className="px-4 py-3.5">
                    <StatusBadge status={apt.status} />
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex flex-col gap-1 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <Paperclip className="h-3.5 w-3.5 text-slate-400" />
                        ID: {apt.idProofKey ? "Attached" : "Missing"}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <FileText className="h-3.5 w-3.5 text-slate-400" />
                        Rx: {apt.prescriptionKey ? "Uploaded" : "Pending"}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                      {onEdit ? (
                        <button
                          type="button"
                          onClick={() => onEdit(apt)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </button>
                      ) : (
                        <Link
                          href={`/appointments?id=${encodeURIComponent(
                            apt.appointmentId
                          )}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </Link>
                      )}

                      {onStatusChange && canConfirm && (
                        <button
                          type="button"
                          onClick={() =>
                            onStatusChange(apt.appointmentId, "CONFIRMED")
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2.5 py-1.5 text-xs font-semibold text-sky-700 ring-1 ring-sky-600/20 hover:bg-sky-100"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Confirm
                        </button>
                      )}

                      {onStatusChange && canComplete && (
                        <button
                          type="button"
                          onClick={() =>
                            onStatusChange(apt.appointmentId, "COMPLETED")
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-600/20 hover:bg-emerald-100"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Complete
                        </button>
                      )}

                      {onStatusChange && canCancel && (
                        <button
                          type="button"
                          onClick={() =>
                            onStatusChange(apt.appointmentId, "CANCELLED")
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 ring-1 ring-rose-600/20 hover:bg-rose-100"
                        >
                          <X className="h-3.5 w-3.5" />
                          Cancel
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
