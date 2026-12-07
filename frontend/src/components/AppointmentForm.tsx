"use client";

import { useState } from "react";
import { AlertCircle, CalendarCheck2, Clock, Upload } from "lucide-react";
import { CLINIC_TIME_SLOTS, buildSlotKey } from "@/lib/mockData";
import { useMediSlot } from "@/lib/session";
import { appointmentFormSchema } from "@/schemas/appointment";
import type { Appointment, AppointmentStatus } from "@/types/medislot";

interface AppointmentFormProps {
  editingAppointment: Appointment | null;
  onSaved: (message: string) => void;
  onCancelEdit?: () => void;
}

const DEFAULT_DATE = "2026-12-08";

export function AppointmentForm({
  editingAppointment,
  onSaved,
  onCancelEdit,
}: AppointmentFormProps) {
  const {
    currentUser,
    doctors,
    createAppointment,
    updateAppointment,
    isSlotTaken,
  } = useMediSlot();

  const [patientName, setPatientName] = useState(
    editingAppointment?.patientName ??
      (currentUser.role === "PATIENT" ? currentUser.name : "")
  );
  const [doctorId, setDoctorId] = useState(
    editingAppointment?.doctorId ?? doctors[0]?.userId ?? ""
  );
  const [appointmentDate, setAppointmentDate] = useState(
    editingAppointment?.appointmentDate ?? DEFAULT_DATE
  );
  const [appointmentTime, setAppointmentTime] = useState(
    editingAppointment?.appointmentTime ?? "10:00"
  );
  const [status, setStatus] = useState<AppointmentStatus>(
    editingAppointment?.status ?? "PENDING"
  );
  const [idProofKey, setIdProofKey] = useState(
    editingAppointment?.idProofKey ?? ""
  );
  const [prescriptionKey, setPrescriptionKey] = useState(
    editingAppointment?.prescriptionKey ?? ""
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const canManageStatus =
    currentUser.role === "DOCTOR" || currentUser.role === "ADMIN";

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});

    const parsed = appointmentFormSchema.safeParse({
      patientName,
      doctorId,
      appointmentDate,
      appointmentTime,
      status,
      idProofKey,
      prescriptionKey,
    });

    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      setFormError("Please review the highlighted fields before saving.");
      return;
    }

    const payload = {
      patientId: editingAppointment?.patientId ?? currentUser.userId,
      patientName: parsed.data.patientName,
      doctorId: parsed.data.doctorId,
      appointmentDate: parsed.data.appointmentDate,
      appointmentTime: parsed.data.appointmentTime,
      status: canManageStatus
        ? parsed.data.status
        : editingAppointment
          ? editingAppointment.status
          : ("PENDING" as AppointmentStatus),
      idProofKey: parsed.data.idProofKey ? parsed.data.idProofKey : null,
      prescriptionKey:
        canManageStatus && parsed.data.prescriptionKey
          ? parsed.data.prescriptionKey
          : (editingAppointment?.prescriptionKey ?? null),
    };

    const result = editingAppointment
      ? updateAppointment(editingAppointment.appointmentId, payload)
      : createAppointment(payload);

    if (!result.ok) {
      setFormError(result.error ?? "Unable to save appointment.");
      return;
    }

    onSaved(
      editingAppointment
        ? `Updated appointment ${editingAppointment.appointmentId}.`
        : `Booked slot ${result.appointment?.slotKey}.`
    );

    if (!editingAppointment) {
      setIdProofKey("");
      setPrescriptionKey("");
    }
  };

  const previewSlotKey =
    doctorId && appointmentDate && appointmentTime
      ? buildSlotKey(doctorId, appointmentDate, appointmentTime)
      : "";

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
      noValidate
    >
      <div className="mb-6 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            {editingAppointment
              ? `Edit Appointment (${editingAppointment.appointmentId})`
              : "Book New Appointment"}
          </h2>
          <p className="text-xs text-slate-500">
            Atomic slot key:{" "}
            <span className="font-mono text-slate-700">
              {previewSlotKey || "Select doctor, date, and time"}
            </span>
          </p>
        </div>

        {editingAppointment && onCancelEdit && (
          <button
            type="button"
            onClick={onCancelEdit}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            Switch to New Booking
          </button>
        )}
      </div>

      {formError && (
        <div
          role="alert"
          className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{formError}</span>
        </div>
      )}

      <div className="grid gap-5 md:grid-cols-2">
        <div>
          <label
            htmlFor="patientName"
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600"
          >
            Patient Name
          </label>
          <input
            id="patientName"
            type="text"
            value={patientName}
            onChange={(e) => setPatientName(e.target.value)}
            placeholder="e.g. Rohan Sharma"
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
          />
          {fieldErrors.patientName && (
            <p className="mt-1 text-xs text-rose-600">
              {fieldErrors.patientName}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="doctorId"
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600"
          >
            Consulting Doctor
          </label>
          <select
            id="doctorId"
            value={doctorId}
            onChange={(e) => setDoctorId(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
          >
            {doctors.map((doc) => (
              <option key={doc.userId} value={doc.userId}>
                {doc.name} {doc.specialty ? `— ${doc.specialty}` : ""}
              </option>
            ))}
          </select>
          {fieldErrors.doctorId && (
            <p className="mt-1 text-xs text-rose-600">{fieldErrors.doctorId}</p>
          )}
        </div>

        <div>
          <label
            htmlFor="appointmentDate"
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600"
          >
            Appointment Date
          </label>
          <input
            id="appointmentDate"
            type="date"
            value={appointmentDate}
            onChange={(e) => setAppointmentDate(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
          />
          {fieldErrors.appointmentDate && (
            <p className="mt-1 text-xs text-rose-600">
              {fieldErrors.appointmentDate}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="status"
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600"
          >
            Appointment Status
          </label>
          <select
            id="status"
            value={status}
            disabled={!canManageStatus}
            onChange={(e) => setStatus(e.target.value as AppointmentStatus)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
          >
            <option value="PENDING">PENDING</option>
            <option value="CONFIRMED">CONFIRMED</option>
            <option value="COMPLETED">COMPLETED</option>
            <option value="CANCELLED">CANCELLED</option>
          </select>
          {!canManageStatus && (
            <p className="mt-1 text-[11px] text-slate-500">
              Only Doctors or Admins can confirm or complete appointments.
            </p>
          )}
        </div>
      </div>

      <div className="mt-6">
        <div className="mb-2 flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600">
            <Clock className="h-3.5 w-3.5 text-teal-600" />
            Select Time Slot
          </span>
          <span className="text-[11px] text-slate-500">
            Booked slots are blocked to prevent double booking
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 md:grid-cols-7">
          {CLINIC_TIME_SLOTS.map((slot) => {
            const taken = isSlotTaken(
              doctorId,
              appointmentDate,
              slot,
              editingAppointment?.appointmentId
            );
            const selected = appointmentTime === slot;

            return (
              <button
                key={slot}
                type="button"
                disabled={taken}
                onClick={() => setAppointmentTime(slot)}
                className={`rounded-xl border px-2.5 py-2 text-xs font-semibold transition ${
                  taken
                    ? "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 line-through"
                    : selected
                      ? "border-teal-600 bg-teal-600 text-white shadow-xs"
                      : "border-slate-200 bg-white text-slate-700 hover:border-teal-400 hover:bg-teal-50"
                }`}
              >
                {slot}
              </button>
            );
          })}
        </div>
        {fieldErrors.appointmentTime && (
          <p className="mt-1 text-xs text-rose-600">
            {fieldErrors.appointmentTime}
          </p>
        )}
      </div>

      <div className="mt-6 grid gap-5 md:grid-cols-2">
        <div>
          <label
            htmlFor="idProofKey"
            className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600"
          >
            <Upload className="h-3.5 w-3.5 text-teal-600" />
            ID Proof S3 Key (Preview)
          </label>
          <input
            id="idProofKey"
            type="text"
            value={idProofKey}
            onChange={(e) => setIdProofKey(e.target.value)}
            placeholder="id-proofs/apt_123/aadhaar.pdf"
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 font-mono text-xs text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
          />
          <p className="mt-1 text-[11px] text-slate-500">
            S3 presigned upload integration will be wired in Hour 2.
          </p>
        </div>

        <div>
          <label
            htmlFor="prescriptionKey"
            className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600"
          >
            <Upload className="h-3.5 w-3.5 text-teal-600" />
            Prescription S3 Key (Doctor/Admin)
          </label>
          <input
            id="prescriptionKey"
            type="text"
            value={prescriptionKey}
            disabled={!canManageStatus}
            onChange={(e) => setPrescriptionKey(e.target.value)}
            placeholder="prescriptions/apt_123/rx.pdf"
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 font-mono text-xs text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
          />
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-5">
        {editingAppointment && onCancelEdit && (
          <button
            type="button"
            onClick={onCancelEdit}
            className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel Edit
          </button>
        )}
        <button
          type="submit"
          className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-teal-700"
        >
          <CalendarCheck2 className="h-4 w-4" />
          {editingAppointment ? "Update Appointment" : "Reserve Time Slot"}
        </button>
      </div>
    </form>
  );
}
