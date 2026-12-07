"use client";

import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { AppointmentForm } from "@/components/AppointmentForm";
import { AppointmentTable } from "@/components/AppointmentTable";
import { useMediSlot } from "@/lib/session";
import type { Appointment, AppointmentStatus } from "@/types/medislot";

function AppointmentsContent() {
  const searchParams = useSearchParams();
  const initialEditId = searchParams.get("id");

  const {
    currentUser,
    appointments,
    updateAppointmentStatus,
    getDoctorName,
  } = useMediSlot();

  const [selectedEditId, setSelectedEditId] = useState<string | null>(
    initialEditId
  );
  const [feedback, setFeedback] = useState<string | null>(null);

  const visibleAppointments = useMemo(() => {
    if (currentUser.role === "PATIENT") {
      return appointments.filter((apt) => apt.patientId === currentUser.userId);
    }
    if (currentUser.role === "DOCTOR") {
      return appointments.filter((apt) => apt.doctorId === currentUser.userId);
    }
    return appointments;
  }, [appointments, currentUser]);

  const editingAppointment: Appointment | null = useMemo(() => {
    if (!selectedEditId) return null;
    return (
      appointments.find((apt) => apt.appointmentId === selectedEditId) ?? null
    );
  }, [appointments, selectedEditId]);

  const handleSaved = (message: string) => {
    setFeedback(message);
    setSelectedEditId(null);
  };

  const handleStatusChange = (
    appointmentId: string,
    nextStatus: AppointmentStatus
  ) => {
    const result = updateAppointmentStatus(appointmentId, nextStatus);
    if (!result.ok) {
      setFeedback(result.error ?? "Unable to update status.");
      return;
    }
    setFeedback(`Appointment ${appointmentId} updated to ${nextStatus}.`);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Add &amp; Edit Appointments
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Reserve a unique doctor/date/time slot or select an existing record
          below to reschedule or update documents.
        </p>
      </div>

      {feedback && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {feedback}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      <AppointmentForm
        key={editingAppointment?.appointmentId ?? `new-${currentUser.userId}`}
        editingAppointment={editingAppointment}
        onSaved={handleSaved}
        onCancelEdit={() => setSelectedEditId(null)}
      />

      <section className="space-y-3">
        <h2 className="text-base font-bold text-slate-900">
          Existing Appointments ({visibleAppointments.length})
        </h2>
        <AppointmentTable
          appointments={visibleAppointments}
          role={currentUser.role}
          getDoctorName={getDoctorName}
          onEdit={(apt) => {
            setSelectedEditId(apt.appointmentId);
            setFeedback(null);
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          onStatusChange={handleStatusChange}
        />
      </section>
    </div>
  );
}

export default function AppointmentsPage() {
  return (
    <AppShell>
      <Suspense
        fallback={
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-500">
            Loading appointments workspace...
          </div>
        }
      >
        <AppointmentsContent />
      </Suspense>
    </AppShell>
  );
}
