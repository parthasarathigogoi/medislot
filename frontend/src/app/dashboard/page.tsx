"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  CalendarCheck,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Search,
  Stethoscope,
  Users,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { AppointmentTable } from "@/components/AppointmentTable";
import { StatusBadge } from "@/components/StatusBadge";
import { useMediSlot } from "@/lib/session";
import type { AppointmentStatus } from "@/types/medislot";

export default function DashboardPage() {
  const {
    currentUser,
    doctors,
    appointments,
    updateAppointmentStatus,
    getDoctorName,
  } = useMediSlot();

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | AppointmentStatus>(
    "ALL"
  );
  const [doctorFilter, setDoctorFilter] = useState<string>("ALL");
  const [dateFilter, setDateFilter] = useState<string>("");
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  const roleScopedAppointments = useMemo(() => {
    if (currentUser.role === "PATIENT") {
      return appointments.filter((apt) => apt.patientId === currentUser.userId);
    }
    if (currentUser.role === "DOCTOR") {
      return appointments.filter((apt) => apt.doctorId === currentUser.userId);
    }
    return appointments;
  }, [appointments, currentUser]);

  const filteredAppointments = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return roleScopedAppointments.filter((apt) => {
      if (statusFilter !== "ALL" && apt.status !== statusFilter) return false;
      if (
        currentUser.role === "ADMIN" &&
        doctorFilter !== "ALL" &&
        apt.doctorId !== doctorFilter
      ) {
        return false;
      }
      if (dateFilter && apt.appointmentDate !== dateFilter) return false;
      if (!query) return true;

      const docName = getDoctorName(apt.doctorId).toLowerCase();
      return (
        apt.patientName.toLowerCase().includes(query) ||
        apt.appointmentId.toLowerCase().includes(query) ||
        docName.includes(query)
      );
    });
  }, [
    roleScopedAppointments,
    searchQuery,
    statusFilter,
    doctorFilter,
    dateFilter,
    currentUser.role,
    getDoctorName,
  ]);

  const counts = useMemo(() => {
    return {
      total: roleScopedAppointments.length,
      pending: roleScopedAppointments.filter((a) => a.status === "PENDING")
        .length,
      confirmed: roleScopedAppointments.filter((a) => a.status === "CONFIRMED")
        .length,
      completed: roleScopedAppointments.filter((a) => a.status === "COMPLETED")
        .length,
    };
  }, [roleScopedAppointments]);

  const nextConfirmedVisit = useMemo(() => {
    return roleScopedAppointments.find((apt) => apt.status === "CONFIRMED");
  }, [roleScopedAppointments]);

  const handleStatusChange = (
    appointmentId: string,
    nextStatus: AppointmentStatus
  ) => {
    const result = updateAppointmentStatus(appointmentId, nextStatus);
    if (!result.ok) {
      setBannerMessage(result.error ?? "Status update failed.");
      return;
    }
    setBannerMessage(
      `Appointment ${appointmentId} marked as ${nextStatus}.`
    );
  };

  const roleSubtitle =
    currentUser.role === "PATIENT"
      ? "Track your booked visits, upload ID proof, and reschedule open slots."
      : currentUser.role === "DOCTOR"
        ? "Review your patient queue, confirm bookings, and complete consultations."
        : "Monitor clinic-wide bookings across all doctors and manage slot utilization.";

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-700 ring-1 ring-teal-600/20">
              {currentUser.role} VIEW
            </span>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
              Welcome back, {currentUser.name}
            </h1>
            <p className="mt-1 text-sm text-slate-600">{roleSubtitle}</p>
          </div>

          <Link
            href="/appointments"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-teal-700"
          >
            <CalendarPlus className="h-4 w-4" />
            {currentUser.role === "PATIENT"
              ? "Book Appointment"
              : "Add / Edit Appointment"}
          </Link>
        </div>

        {bannerMessage && (
          <div className="flex items-center justify-between rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-800">
            <span>{bannerMessage}</span>
            <button
              type="button"
              onClick={() => setBannerMessage(null)}
              className="text-xs font-semibold underline"
            >
              Dismiss
            </button>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-semibold uppercase tracking-wide">
                {currentUser.role === "ADMIN"
                  ? "Total Clinic Bookings"
                  : "Total Visits"}
              </span>
              <CalendarCheck className="h-4 w-4 text-teal-600" />
            </div>
            <p className="mt-3 text-3xl font-bold text-slate-900">
              {counts.total}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-semibold uppercase tracking-wide">
                Pending
              </span>
              <Clock className="h-4 w-4 text-amber-600" />
            </div>
            <p className="mt-3 text-3xl font-bold text-slate-900">
              {counts.pending}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-semibold uppercase tracking-wide">
                Confirmed
              </span>
              <Stethoscope className="h-4 w-4 text-sky-600" />
            </div>
            <p className="mt-3 text-3xl font-bold text-slate-900">
              {counts.confirmed}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-semibold uppercase tracking-wide">
                {currentUser.role === "ADMIN" ? "Active Doctors" : "Completed"}
              </span>
              {currentUser.role === "ADMIN" ? (
                <Users className="h-4 w-4 text-emerald-600" />
              ) : (
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              )}
            </div>
            <p className="mt-3 text-3xl font-bold text-slate-900">
              {currentUser.role === "ADMIN" ? doctors.length : counts.completed}
            </p>
          </div>
        </div>

        {/* Role-specific insight card */}
        {currentUser.role === "PATIENT" && (
          <div className="rounded-2xl border border-teal-200 bg-teal-50/70 p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-sm font-bold text-teal-950">
                  Patient Visit Checklist
                </h2>
                <p className="mt-1 text-xs text-teal-800">
                  {nextConfirmedVisit
                    ? `Next confirmed visit: ${getDoctorName(
                        nextConfirmedVisit.doctorId
                      )} on ${nextConfirmedVisit.appointmentDate} at ${
                        nextConfirmedVisit.appointmentTime
                      }.`
                    : "You have no upcoming confirmed appointments right now."}
                </p>
              </div>
              <Link
                href="/appointments"
                className="inline-flex items-center justify-center rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-teal-800 ring-1 ring-teal-300 hover:bg-teal-100"
              >
                Reserve New Slot
              </Link>
            </div>
          </div>
        )}

        {currentUser.role === "DOCTOR" && (
          <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-sm font-bold text-sky-950">
                  Next Confirmed Patient in Queue
                </h2>
                {nextConfirmedVisit ? (
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-sky-900">
                    <span className="font-semibold">
                      {nextConfirmedVisit.patientName}
                    </span>
                    <span>•</span>
                    <span>
                      {nextConfirmedVisit.appointmentDate} at{" "}
                      {nextConfirmedVisit.appointmentTime}
                    </span>
                    <StatusBadge status={nextConfirmedVisit.status} />
                  </div>
                ) : (
                  <p className="mt-1 text-xs text-sky-800">
                    No confirmed patients remaining in your queue.
                  </p>
                )}
              </div>
              {nextConfirmedVisit && (
                <button
                  type="button"
                  onClick={() =>
                    handleStatusChange(
                      nextConfirmedVisit.appointmentId,
                      "COMPLETED"
                    )
                  }
                  className="rounded-xl bg-sky-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-800"
                >
                  Mark Completed
                </button>
              )}
            </div>
          </div>
        )}

        {currentUser.role === "ADMIN" && (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="text-sm font-bold text-slate-900">
              Doctor Schedule Load Overview
            </h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              {doctors.map((doc) => {
                const activeCount = appointments.filter(
                  (a) => a.doctorId === doc.userId && a.status !== "CANCELLED"
                ).length;
                return (
                  <div
                    key={doc.userId}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3.5"
                  >
                    <p className="text-sm font-semibold text-slate-900">
                      {doc.name}
                    </p>
                    <p className="text-xs text-slate-500">{doc.specialty}</p>
                    <p className="mt-2 text-xs font-semibold text-teal-700">
                      {activeCount} active slot{activeCount === 1 ? "" : "s"}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Filter Bar */}
        <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search patient, doctor, or appointment ID..."
              className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
            />
          </div>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as "ALL" | AppointmentStatus)
            }
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-teal-600"
          >
            <option value="ALL">All Statuses</option>
            <option value="PENDING">Pending</option>
            <option value="CONFIRMED">Confirmed</option>
            <option value="COMPLETED">Completed</option>
            <option value="CANCELLED">Cancelled</option>
          </select>

          {currentUser.role === "ADMIN" && (
            <select
              aria-label="Filter by doctor"
              value={doctorFilter}
              onChange={(e) => setDoctorFilter(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-teal-600"
            >
              <option value="ALL">All Doctors</option>
              {doctors.map((doc) => (
                <option key={doc.userId} value={doc.userId}>
                  {doc.name}
                </option>
              ))}
            </select>
          )}

          <input
            type="date"
            aria-label="Filter by date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-800 outline-none focus:border-teal-600"
          />
        </div>

        <AppointmentTable
          appointments={filteredAppointments}
          role={currentUser.role}
          getDoctorName={getDoctorName}
          onStatusChange={handleStatusChange}
        />
      </div>
    </AppShell>
  );
}
