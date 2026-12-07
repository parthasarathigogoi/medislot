import Link from "next/link";
import {
  ArrowRight,
  CalendarCheck2,
  LockKeyhole,
  ShieldCheck,
  Stethoscope,
} from "lucide-react";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-teal-50/70 via-slate-50 to-white">
      <header className="border-b border-slate-200/80 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-600 text-white shadow-xs">
              <Stethoscope className="h-5 w-5" />
            </span>
            <span className="text-lg font-bold tracking-tight text-slate-900">
              MediSlot
            </span>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="rounded-lg px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
            >
              Sign In
            </Link>
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-teal-700"
            >
              Open Dashboard
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
        <div className="max-w-3xl">
          <span className="inline-flex items-center gap-2 rounded-full bg-teal-100/80 px-3 py-1 text-xs font-semibold text-teal-800">
            <ShieldCheck className="h-3.5 w-3.5" />
            Problem C · Mini Doctor Appointment System
          </span>

          <h1 className="mt-5 text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
            Conflict-free clinic scheduling for Patients, Doctors, and Admins.
          </h1>

          <p className="mt-5 text-lg leading-relaxed text-slate-600">
            MediSlot coordinates doctor time slots with atomic reservation
            semantics, role-tailored clinical dashboards, and digital ID &amp;
            prescription document tracking.
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/login"
              className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-700"
            >
              Sign In to Portal
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/appointments"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              Book an Appointment
            </Link>
          </div>
        </div>

        <div className="mt-16 grid gap-6 md:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <CalendarCheck2 className="h-6 w-6 text-teal-600" />
            <h2 className="mt-4 text-base font-bold text-slate-900">
              Atomic Slot Locking
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Unique{" "}
              <span className="font-mono text-xs text-slate-800">slotKey</span>{" "}
              reservations prevent duplicate doctor/date/time bookings even under
              simultaneous requests.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <Stethoscope className="h-6 w-6 text-teal-600" />
            <h2 className="mt-4 text-base font-bold text-slate-900">
              Role-Tailored Dashboards
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Dedicated views for Patients, Doctors, and Clinic Admins with
              status workflows and quick filtering.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <LockKeyhole className="h-6 w-6 text-teal-600" />
            <h2 className="mt-4 text-base font-bold text-slate-900">
              Static Export Ready
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Built with Next.js App Router, TypeScript, Tailwind CSS, and static
              export configured for AWS S3 + CloudFront in{" "}
              <span className="font-mono text-xs text-slate-800">ap-south-1</span>.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
