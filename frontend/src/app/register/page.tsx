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
  User as UserIcon,
} from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { registerDoctorSchema, registerSchema } from "@/schemas/appointment";

type AccountTab = "PATIENT" | "DOCTOR";

export default function RegisterPage() {
  const router = useRouter();
  const [accountTab, setAccountTab] = useState<AccountTab>("PATIENT");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [medicalRegistrationNumber, setMedicalRegistrationNumber] =
    useState("");
  const [qualification, setQualification] = useState("");
  const [specialization, setSpecialization] = useState("");
  const [yearsOfExperience, setYearsOfExperience] = useState("");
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

    if (accountTab === "PATIENT") {
      const parsed = registerSchema.safeParse({
        name,
        email,
        phone,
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
          phone: parsed.data.phone,
          password: parsed.data.password,
          confirmPassword: parsed.data.confirmPassword,
        });
        setSuccess(res.message || "Account created successfully.");
        router.replace("/login/?registered=patient");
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
      return;
    }

    const parsedExp =
      yearsOfExperience.trim() === "" ? NaN : Number(yearsOfExperience);

    const parsedDoctor = registerDoctorSchema.safeParse({
      name,
      email,
      phone,
      medicalRegistrationNumber,
      qualification,
      specialization,
      yearsOfExperience: parsedExp,
      password,
      confirmPassword,
    });
    if (!parsedDoctor.success) {
      setError(parsedDoctor.error.issues[0]?.message ?? "Check your details.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.registerDoctor({
        name: parsedDoctor.data.name,
        email: parsedDoctor.data.email,
        phone: parsedDoctor.data.phone,
        medicalRegistrationNumber: parsedDoctor.data.medicalRegistrationNumber,
        qualification: parsedDoctor.data.qualification,
        specialization: parsedDoctor.data.specialization,
        yearsOfExperience: parsedDoctor.data.yearsOfExperience,
        password: parsedDoctor.data.password,
        confirmPassword: parsedDoctor.data.confirmPassword,
      });
      setSuccess(
        res.message ||
          "Doctor registration submitted and pending administrator approval."
      );
      router.replace("/login/?registered=doctor");
    } catch (e) {
      if (e instanceof ApiError && e.code === "EMAIL_ALREADY_EXISTS") {
        setError("An account with this email already exists.");
      } else if (
        e instanceof ApiError &&
        e.code === "MEDICAL_REGISTRATION_EXISTS"
      ) {
        setError(
          "A doctor with this medical registration number is already registered."
        );
      } else {
        setError(
          e instanceof Error ? e.message : "Unable to register doctor account."
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center bg-slate-50 p-4">
      <div className="mx-auto grid w-full max-w-5xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm md:grid-cols-5">
        <section className="bg-gradient-to-br from-sky-700 to-teal-600 p-8 text-white md:col-span-2">
          <Link href="/" className="flex items-center gap-2 font-bold">
            <Stethoscope className="h-5 w-5" aria-hidden="true" />
            MediSlot
          </Link>
          <ShieldCheck className="mt-16 h-9 w-9" aria-hidden="true" />
          <h1 className="mt-4 text-2xl font-bold">
            {accountTab === "PATIENT"
              ? "Book doctor visits in seconds."
              : "Join our clinical care network."}
          </h1>
          <p className="mt-3 text-sm text-sky-50">
            {accountTab === "PATIENT"
              ? "Patient accounts become active immediately so you can reserve available slots."
              : "Doctor registrations require clinic administrator verification before sign-in access is granted."}
          </p>
        </section>

        <section className="p-8 md:col-span-3">
          <h2 className="text-xl font-bold text-slate-900">Create account</h2>
          <p className="mt-1 text-sm text-slate-500">
            Choose Patient or Doctor registration. Administrator accounts are
            provisioned internally.
          </p>

          <div
            role="tablist"
            aria-label="Account registration type"
            className="mt-5 grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={accountTab === "PATIENT"}
              onClick={() => {
                setAccountTab("PATIENT");
                setError(null);
                setSuccess(null);
              }}
              className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition ${
                accountTab === "PATIENT"
                  ? "bg-white text-teal-700 shadow-xs ring-1 ring-teal-600/20"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <UserIcon className="h-4 w-4" aria-hidden="true" />
              Patient
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={accountTab === "DOCTOR"}
              onClick={() => {
                setAccountTab("DOCTOR");
                setError(null);
                setSuccess(null);
              }}
              className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition ${
                accountTab === "DOCTOR"
                  ? "bg-white text-teal-700 shadow-xs ring-1 ring-teal-600/20"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Stethoscope className="h-4 w-4" aria-hidden="true" />
              Doctor
            </button>
          </div>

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
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-medium text-slate-700">
                Full Name
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  type="text"
                  autoComplete="name"
                  placeholder={
                    accountTab === "DOCTOR"
                      ? "Dr. Ananya Rao"
                      : "e.g. Asha Patel"
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
                />
              </label>

              <label className="block text-sm font-medium text-slate-700">
                Phone Number
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  type="tel"
                  autoComplete="tel"
                  placeholder="+919800000001"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
                />
              </label>
            </div>

            <label className="block text-sm font-medium text-slate-700">
              Email
              <input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
              />
            </label>

            {accountTab === "DOCTOR" && (
              <div className="grid gap-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-2">
                <label className="block text-sm font-medium text-slate-700">
                  Medical Registration Number
                  <input
                    value={medicalRegistrationNumber}
                    onChange={(e) =>
                      setMedicalRegistrationNumber(e.target.value)
                    }
                    type="text"
                    placeholder="e.g. MCI-2026-4412"
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
                  />
                </label>

                <label className="block text-sm font-medium text-slate-700">
                  Qualification
                  <input
                    value={qualification}
                    onChange={(e) => setQualification(e.target.value)}
                    type="text"
                    placeholder="e.g. MBBS, MD"
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
                  />
                </label>

                <label className="block text-sm font-medium text-slate-700">
                  Specialization
                  <input
                    value={specialization}
                    onChange={(e) => setSpecialization(e.target.value)}
                    type="text"
                    placeholder="e.g. Cardiology"
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
                  />
                </label>

                <label className="block text-sm font-medium text-slate-700">
                  Years of Experience
                  <input
                    value={yearsOfExperience}
                    onChange={(e) => setYearsOfExperience(e.target.value)}
                    type="number"
                    min={0}
                    max={70}
                    placeholder="e.g. 6"
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
                  />
                </label>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-medium text-slate-700">
                Password
                <span className="relative mt-1 block">
                  <input
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder="Min 8 chars, letter & number"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 pr-10 text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
                  />
                  <button
                    type="button"
                    aria-label={
                      showPassword ? "Hide password" : "Show password"
                    }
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
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-teal-700 disabled:opacity-60"
            >
              {submitting
                ? "Submitting…"
                : accountTab === "PATIENT"
                  ? "Register as Patient"
                  : "Submit Doctor Application"}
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
