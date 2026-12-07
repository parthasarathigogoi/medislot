"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  ShieldCheck,
  Stethoscope,
} from "lucide-react";
import { useMediSlot } from "@/lib/session";
import { getPostLoginRoute, loginSchema } from "@/schemas/appointment";
import { ApiError } from "@/lib/api";

function RegisteredBanner() {
  const searchParams = useSearchParams();
  const registered = searchParams.get("registered");

  if (registered === "doctor") {
    return (
      <p
        role="status"
        className="mt-5 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800"
      >
        <Clock className="h-4 w-4 shrink-0" />
        <span>
          Doctor application submitted. You can sign in once an administrator
          approves your account.
        </span>
      </p>
    );
  }

  if (registered === "1" || registered === "patient") {
    return (
      <p
        role="status"
        className="mt-5 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700"
      >
        <CheckCircle2 className="h-4 w-4 shrink-0" />
        <span>Account created successfully. Please sign in.</span>
      </p>
    );
  }

  return null;
}

export default function LoginPage() {
  const router = useRouter();
  const { signIn } = useMediSlot();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check your details.");
      return;
    }

    setSubmitting(true);
    try {
      const authenticatedUser = await signIn(
        parsed.data.email,
        parsed.data.password
      );
      router.replace(getPostLoginRoute(authenticatedUser.role));
    } catch (e) {
      if (e instanceof ApiError) {
        if (e.code === "INVALID_CREDENTIALS") {
          setError("Invalid email or password.");
        } else if (e.code === "DOCTOR_PENDING_APPROVAL") {
          setError(
            "Your doctor account is pending administrator approval. Please check back later."
          );
        } else if (e.code === "DOCTOR_REJECTED") {
          setError(
            "Your doctor registration was rejected. Please contact the clinic administrator."
          );
        } else {
          setError(e.message || "Unable to sign in.");
        }
      } else {
        setError(e instanceof Error ? e.message : "Unable to sign in.");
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
            Care, scheduled with confidence.
          </h1>
          <p className="mt-3 text-sm text-sky-50">
            Unified sign-in for patients, approved doctors, and clinic
            administrators.
          </p>
        </section>

        <section className="p-8 md:col-span-3">
          <h2 className="text-xl font-bold text-slate-900">Sign in</h2>
          <p className="mt-1 text-sm text-slate-500">
            Use your clinic credentials.
          </p>

          <Suspense fallback={null}>
            <RegisteredBanner />
          </Suspense>

          {error && (
            <p
              role="alert"
              className="mt-5 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </p>
          )}

          <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
            <label className="block text-sm font-medium text-slate-700">
              Email
              <input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                type="email"
                autoComplete="email"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
              />
            </label>

            <label className="block text-sm font-medium text-slate-700">
              Password
              <span className="relative mt-1 block">
                <input
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  type={show ? "text" : "password"}
                  autoComplete="current-password"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 pr-10 text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
                />
                <button
                  type="button"
                  aria-label={show ? "Hide password" : "Show password"}
                  onClick={() => setShow(!show)}
                  className="absolute right-3 top-3 text-slate-500 hover:text-slate-700"
                >
                  {show ? (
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
              {submitting ? "Signing in…" : "Sign in"}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-600">
            New to MediSlot?{" "}
            <Link
              href="/register"
              className="font-semibold text-teal-700 hover:underline"
            >
              Create an account
            </Link>
          </p>
        </section>
      </div>
    </main>
  );
}
