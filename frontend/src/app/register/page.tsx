"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  ShieldCheck,
  Stethoscope,
} from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { registerSchema } from "@/schemas/appointment";

export default function RegisterPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSuccess(null);

    const parsed = registerSchema.safeParse({
      name,
      email,
      password,
      confirmPassword,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check your details.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.register({
        name: parsed.data.name,
        email: parsed.data.email,
        password: parsed.data.password,
        confirmPassword: parsed.data.confirmPassword,
      });
      setSuccess(res.message || "Account created successfully. Redirecting…");
      router.replace("/login/?registered=1");
    } catch (e) {
      if (e instanceof ApiError && e.code === "EMAIL_ALREADY_EXISTS") {
        setError("An account with this email already exists.");
      } else {
        setError(
          e instanceof Error ? e.message : "Unable to create your account."
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center bg-slate-50 p-4">
      <div className="mx-auto grid w-full max-w-4xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm md:grid-cols-5">
        <section className="bg-gradient-to-br from-sky-700 to-teal-600 p-8 text-white md:col-span-2">
          <Link href="/" className="flex items-center gap-2 font-bold">
            <Stethoscope className="h-5 w-5" aria-hidden="true" />
            MediSlot
          </Link>
          <ShieldCheck className="mt-16 h-9 w-9" aria-hidden="true" />
          <h1 className="mt-4 text-2xl font-bold">
            Book doctor visits in seconds.
          </h1>
          <p className="mt-3 text-sm text-sky-50">
            Create your patient account to reserve available clinic slots and
            manage your appointments securely.
          </p>
        </section>

        <section className="p-8 md:col-span-3">
          <h2 className="text-xl font-bold text-slate-900">
            Create patient account
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Self-registration creates a patient profile.
          </p>

          {error && (
            <p
              role="alert"
              className="mt-5 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </p>
          )}

          {success && (
            <p
              role="status"
              className="mt-5 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{success}</span>
            </p>
          )}

          <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
            <label className="block text-sm font-medium text-slate-700">
              Full Name
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                type="text"
                autoComplete="name"
                placeholder="e.g. Asha Patel"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
              />
            </label>

            <label className="block text-sm font-medium text-slate-700">
              Email
              <input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                type="email"
                autoComplete="email"
                placeholder="patient@example.com"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
              />
            </label>

            <label className="block text-sm font-medium text-slate-700">
              Password
              <span className="relative mt-1 block">
                <input
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="Min 8 chars, include letter & number"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 pr-10 text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-3 text-slate-500 hover:text-slate-700"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </span>
            </label>

            <label className="block text-sm font-medium text-slate-700">
              Confirm Password
              <span className="relative mt-1 block">
                <input
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  type={showConfirm ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="Re-enter password"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 pr-10 text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
                />
                <button
                  type="button"
                  aria-label={
                    showConfirm
                      ? "Hide confirm password"
                      : "Show confirm password"
                  }
                  onClick={() => setShowConfirm((prev) => !prev)}
                  className="absolute right-3 top-3 text-slate-500 hover:text-slate-700"
                >
                  {showConfirm ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </span>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-teal-700 disabled:opacity-60"
            >
              {submitting ? "Creating account…" : "Register"}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-600">
            Already have an account?{" "}
            <Link
              href="/login"
              className="font-semibold text-teal-700 hover:underline"
            >
              Sign in
            </Link>
          </p>
        </section>
      </div>
    </main>
  );
}
