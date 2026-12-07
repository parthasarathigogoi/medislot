"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ShieldAlert,
  UserPlus,
  XCircle,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { api, ApiError } from "@/lib/api";
import { useMediSlot } from "@/lib/session";
import { registerSchema } from "@/schemas/appointment";
import type { AccountStatus, User } from "@/types/medislot";

type DoctorStatusFilter = "ALL" | "PENDING_APPROVAL" | "APPROVED" | "REJECTED";

const STATUS_BADGE: Record<AccountStatus, string> = {
  ACTIVE: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  APPROVED: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  PENDING_APPROVAL: "bg-amber-50 text-amber-700 ring-amber-600/20",
  REJECTED: "bg-rose-50 text-rose-700 ring-rose-600/20",
};

export default function AdminPage() {
  const { user, token, loading, signOut } = useMediSlot();
  const [doctors, setDoctors] = useState<User[]>([]);
  const [statusFilter, setStatusFilter] =
    useState<DoctorStatusFilter>("PENDING_APPROVAL");
  const [refreshTick, setRefreshTick] = useState(0);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [adminName, setAdminName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPhone, setAdminPhone] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [adminConfirmPassword, setAdminConfirmPassword] = useState("");
  const [creatingAdmin, setCreatingAdmin] = useState(false);

  const isAdmin = user?.role === "ADMIN";
  const requestKey =
    token && isAdmin ? `${token}:${statusFilter}:${refreshTick}` : null;
  const fetching = Boolean(requestKey && loadedKey !== requestKey);

  const triggerRefresh = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  useEffect(() => {
    if (!token || !isAdmin || !requestKey) return;

    let cancelled = false;
    api
      .adminDoctors(token, statusFilter === "ALL" ? undefined : statusFilter)
      .then((res) => {
        if (!cancelled) setDoctors(res.items);
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        if (e instanceof ApiError && e.status === 401) {
          signOut();
          location.replace("/login");
        } else {
          setIsError(true);
          setMessage(
            e instanceof Error ? e.message : "Failed to load doctor applications."
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoadedKey(requestKey);
      });

    return () => {
      cancelled = true;
    };
  }, [token, isAdmin, statusFilter, requestKey, signOut]);

  async function handleDecision(
    doctorId: string,
    decision: "APPROVED" | "REJECTED"
  ) {
    if (!token) return;
    setBusyId(doctorId);
    setIsError(false);
    setMessage("");
    try {
      const res = await api.adminApproveDoctor(token, doctorId, decision);
      setMessage(res.message);
      triggerRefresh();
    } catch (e) {
      setIsError(true);
      setMessage(e instanceof Error ? e.message : "Action failed.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleCreateAdmin(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    setIsError(false);
    setMessage("");

    const parsed = registerSchema.safeParse({
      name: adminName,
      email: adminEmail,
      phone: adminPhone,
      password: adminPassword,
      confirmPassword: adminConfirmPassword,
    });
    if (!parsed.success) {
      setIsError(true);
      setMessage(parsed.error.issues[0]?.message ?? "Invalid admin details.");
      return;
    }

    setCreatingAdmin(true);
    try {
      const res = await api.adminCreateUser(token, {
        name: parsed.data.name,
        email: parsed.data.email,
        phone: parsed.data.phone,
        password: parsed.data.password,
        confirmPassword: parsed.data.confirmPassword,
      });
      setMessage(res.message);
      setAdminName("");
      setAdminEmail("");
      setAdminPhone("");
      setAdminPassword("");
      setAdminConfirmPassword("");
    } catch (err) {
      setIsError(true);
      setMessage(
        err instanceof Error ? err.message : "Unable to create admin account."
      );
    } finally {
      setCreatingAdmin(false);
    }
  }

  if (loading) {
    return (
      <main className="grid min-h-screen place-items-center bg-slate-50 p-6">
        <p className="text-sm font-medium text-slate-600">
          Verifying administrator access…
        </p>
      </main>
    );
  }

  if (!user || !isAdmin) {
    return (
      <main className="grid min-h-screen place-items-center bg-slate-50 p-6">
        <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </span>
          <h1 className="mt-4 text-xl font-bold text-slate-900">
            Access Denied
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            This page is restricted to clinic administrators. API authorization
            remains enforced by the server.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link
              href={user ? "/dashboard" : "/login"}
              className="rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-700"
            >
              {user ? "Back to Dashboard" : "Sign In"}
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              Admin Dashboard
            </h1>
            <p className="text-sm text-slate-500">
              Review doctor applications and provision clinic administrators.
            </p>
          </div>
          <Link
            href="/dashboard"
            className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Clinic Schedule Overview
          </Link>
        </div>

        {message && (
          <p
            role={isError ? "alert" : "status"}
            className={`rounded-xl border p-3 text-sm ${
              isError
                ? "border-rose-200 bg-rose-50 text-rose-700"
                : "border-emerald-200 bg-emerald-50 text-emerald-800"
            }`}
          >
            {message}
          </p>
        )}

        <section className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-lg font-bold text-slate-900">
              Doctor Applications
            </h2>
            <select
              aria-label="Filter doctors by approval status"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as DoctorStatusFilter)
              }
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="PENDING_APPROVAL">Pending Approval</option>
              <option value="APPROVED">Approved</option>
              <option value="REJECTED">Rejected</option>
              <option value="ALL">All Doctors</option>
            </select>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="p-4">Doctor</th>
                  <th className="p-4">Registration &amp; Credentials</th>
                  <th className="p-4">Status</th>
                  <th className="p-4 text-right">Decision</th>
                </tr>
              </thead>
              <tbody>
                {fetching ? (
                  <tr>
                    <td colSpan={4} className="p-8 text-center text-slate-500">
                      Loading doctor applications…
                    </td>
                  </tr>
                ) : (
                  doctors.map((doc) => {
                    const status = doc.accountStatus ?? "PENDING_APPROVAL";
                    return (
                      <tr
                        key={doc.userId}
                        className="border-t border-slate-100"
                      >
                        <td className="p-4">
                          <p className="font-semibold text-slate-900">
                            {doc.name}
                          </p>
                          <p className="text-xs text-slate-500">{doc.email}</p>
                          <p className="text-xs text-slate-500">
                            {doc.phone ?? doc.mobile}
                          </p>
                        </td>
                        <td className="p-4">
                          <p className="font-mono text-xs text-slate-800">
                            {doc.medicalRegistrationNumber ?? "—"}
                          </p>
                          <p className="text-xs text-slate-600">
                            {doc.qualification ?? "—"} ·{" "}
                            {doc.specialization ?? "—"} ·{" "}
                            {doc.yearsOfExperience ?? 0} yrs
                          </p>
                        </td>
                        <td className="p-4">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${
                              STATUS_BADGE[status]
                            }`}
                          >
                            {status}
                          </span>
                        </td>
                        <td className="p-4 text-right">
                          <div className="inline-flex gap-2">
                            {status !== "APPROVED" && (
                              <button
                                type="button"
                                disabled={busyId === doc.userId}
                                onClick={() =>
                                  handleDecision(doc.userId, "APPROVED")
                                }
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Approve
                              </button>
                            )}
                            {status !== "REJECTED" && (
                              <button
                                type="button"
                                disabled={busyId === doc.userId}
                                onClick={() =>
                                  handleDecision(doc.userId, "REJECTED")
                                }
                                className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                Reject
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
            {!fetching && doctors.length === 0 && (
              <p className="p-8 text-center text-sm text-slate-500">
                No doctor applications found for this filter.
              </p>
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-2">
            <UserPlus className="h-5 w-5 text-teal-600" aria-hidden="true" />
            <h2 className="text-lg font-bold text-slate-900">
              Create Administrator Account
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Admin accounts cannot be self-registered publicly; only existing
            administrators can create new admins.
          </p>

          <form
            onSubmit={handleCreateAdmin}
            className="mt-4 grid gap-4 sm:grid-cols-2"
            noValidate
          >
            <input
              type="text"
              placeholder="Admin Full Name"
              value={adminName}
              onChange={(e) => setAdminName(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
            />
            <input
              type="email"
              placeholder="Admin Email"
              value={adminEmail}
              onChange={(e) => setAdminEmail(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
            />
            <input
              type="tel"
              placeholder="Phone (10-15 digits)"
              value={adminPhone}
              onChange={(e) => setAdminPhone(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
            />
            <div />
            <input
              type="password"
              placeholder="Password (min 8 chars, letter & number)"
              value={adminPassword}
              onChange={(e) => setAdminPassword(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
            />
            <input
              type="password"
              placeholder="Confirm Password"
              value={adminConfirmPassword}
              onChange={(e) => setAdminConfirmPassword(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
            />
            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={creatingAdmin}
                className="rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
              >
                {creatingAdmin ? "Creating Admin…" : "Create Admin User"}
              </button>
            </div>
          </form>
        </section>
      </div>
    </AppShell>
  );
}
