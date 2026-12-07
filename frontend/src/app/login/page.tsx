"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  ShieldCheck,
  Stethoscope,
} from "lucide-react";
import { useMediSlot } from "@/lib/session";
import { loginSchema } from "@/schemas/appointment";
import type { UserRole } from "@/types/medislot";

const DEMO_ACCOUNTS: { label: string; email: string; role: UserRole }[] = [
  { label: "Patient", email: "rohan.sharma@medislot.in", role: "PATIENT" },
  { label: "Doctor", email: "ananya.rao@medislot.in", role: "DOCTOR" },
  { label: "Admin", email: "admin@medislot.in", role: "ADMIN" },
];

export default function LoginPage() {
  const router = useRouter();
  const { signInDemo } = useMediSlot();

  const [email, setEmail] = useState("rohan.sharma@medislot.in");
  const [password, setPassword] = useState("medislot123");
  const [role, setRole] = useState<UserRole>("PATIENT");
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});

    const parsed = loginSchema.safeParse({ email, password, role });
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      setFormError("Please fix the validation errors below.");
      return;
    }

    signInDemo(parsed.data.email, parsed.data.role);
    router.push("/dashboard");
  };

  const applyDemoAccount = (demoEmail: string, demoRole: UserRole) => {
    setEmail(demoEmail);
    setRole(demoRole);
    setPassword("medislot123");
    setFormError(null);
    setFieldErrors({});
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-600 text-white">
              <Stethoscope className="h-5 w-5" />
            </span>
            <span className="text-lg font-bold tracking-tight text-slate-900">
              MediSlot
            </span>
          </Link>
          <span className="text-xs font-medium text-slate-500">
            Clinic Appointment Portal
          </span>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 items-center px-4 py-10 sm:px-6">
        <div className="grid w-full overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm lg:grid-cols-12">
          <div className="flex flex-col justify-between bg-gradient-to-br from-teal-700 via-teal-600 to-cyan-700 p-8 text-white lg:col-span-5 lg:p-10">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
                <ShieldCheck className="h-3.5 w-3.5" />
                Trusted Care, Zero Wait
              </span>
              <h1 className="mt-5 text-2xl font-bold leading-snug sm:text-3xl">
                Streamlined doctor visits for modern clinics.
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-teal-50">
                Reserve verified time slots, manage clinical queues, and track
                ID proofs and prescriptions in one place.
              </p>
            </div>

            <ul className="mt-8 space-y-2.5 text-sm text-teal-50">
              <li>• Conflict-free doctor/date/time slot locking</li>
              <li>• Patient, Doctor, and Admin role views</li>
              <li>• Planned AWS Serverless backend in ap-south-1</li>
            </ul>
          </div>

          <div className="p-8 lg:col-span-7 lg:p-10">
            <h2 className="text-xl font-bold text-slate-900">
              Sign in to MediSlot
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Use your clinic email or choose a demo role below to preview
              dashboards.
            </p>

            {formError && (
              <div
                role="alert"
                className="mt-5 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
              <div>
                <label
                  htmlFor="email"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600"
                >
                  Email Address
                </label>
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@medislot.in"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
                />
                {fieldErrors.email && (
                  <p className="mt-1 text-xs text-rose-600">
                    {fieldErrors.email}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 pr-11 text-sm text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-600"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
                {fieldErrors.password && (
                  <p className="mt-1 text-xs text-rose-600">
                    {fieldErrors.password}
                  </p>
                )}
              </div>

              <div>
                <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Role Preview
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {(["PATIENT", "DOCTOR", "ADMIN"] as UserRole[]).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRole(r)}
                      className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                        role === r
                          ? "border-teal-600 bg-teal-50 text-teal-800"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 px-5 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-teal-700"
              >
                Sign In to Dashboard
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>

            <div className="mt-6 border-t border-slate-100 pt-5">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Quick Fill Demo Accounts
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.role}
                    type="button"
                    onClick={() => applyDemoAccount(acc.email, acc.role)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    {acc.label}: {acc.email}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
