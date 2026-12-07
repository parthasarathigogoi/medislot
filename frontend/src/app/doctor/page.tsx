"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Search, ShieldAlert, X } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import {
  api,
  ApiError,
  type AppointmentStatusCounts,
} from "@/lib/api";
import { getTotalPages } from "@/lib/appointmentFilters";
import { useMediSlot } from "@/lib/session";
import { validatePrescriptionFile } from "@/schemas/appointment";
import type { Appointment, AppointmentStatus } from "@/types/medislot";

const PAGE_SIZE = 10;

export default function DoctorDashboardPage() {
  const { user, token, loading, signOut } = useMediSlot();
  const [items, setItems] = useState<Appointment[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [counts, setCounts] = useState<AppointmentStatusCounts | null>(null);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"ALL" | AppointmentStatus>("ALL");
  const [dateFilter, setDateFilter] = useState("");
  const [page, setPage] = useState(1);
  const [refreshTick, setRefreshTick] = useState(0);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);

  const isApprovedDoctor =
    user?.role === "DOCTOR" && user.accountStatus === "APPROVED";

  const params = new URLSearchParams();
  params.set("page", String(page));
  params.set("limit", String(PAGE_SIZE));
  if (query.trim()) params.set("search", query.trim());
  if (status !== "ALL") params.set("status", status);
  if (dateFilter) params.set("date", dateFilter);

  const queryStr = `?${params.toString()}`;
  const requestKey =
    token && isApprovedDoctor ? `${token}:${queryStr}:${refreshTick}` : null;
  const fetching = Boolean(requestKey && loadedKey !== requestKey);

  const triggerRefresh = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  useEffect(() => {
    if (!loading && !token) {
      location.replace("/login");
      return;
    }
    if (!token || !isApprovedDoctor || !requestKey) return;

    let cancelled = false;
    api
      .appointments(token, queryStr)
      .then((res) => {
        if (cancelled) return;
        setItems(res.items);
        const resolvedTotal = res.total ?? res.items.length;
        setTotal(resolvedTotal);
        setTotalPages(
          res.totalPages || getTotalPages(resolvedTotal, PAGE_SIZE)
        );
        setCounts(res.counts ?? null);
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        if (e instanceof ApiError && e.status === 401) {
          signOut();
          location.replace("/login");
        } else {
          setIsError(true);
          setMessage(
            e instanceof Error ? e.message : "Failed to load appointments."
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoadedKey(requestKey);
      });

    return () => {
      cancelled = true;
    };
  }, [token, loading, isApprovedDoctor, queryStr, requestKey, signOut]);

  async function handleStatus(
    id: string,
    nextStatus: "CONFIRMED" | "COMPLETED" | "CANCELLED"
  ) {
    if (!token) return;
    if (nextStatus === "CANCELLED" && !confirm("Cancel this appointment?")) {
      return;
    }
    setIsError(false);
    try {
      if (nextStatus === "CANCELLED") {
        await api.cancel(token, id);
      } else {
        await api.update(token, id, { status: nextStatus });
      }
      setMessage(`Appointment ${nextStatus.toLowerCase()}.`);
      triggerRefresh();
    } catch (err) {
      setIsError(true);
      setMessage(err instanceof Error ? err.message : "Update failed");
    }
  }

  async function handlePrescription(id: string, rxFile: File) {
    if (!token) return;
    setIsError(false);
    const fileErr = validatePrescriptionFile(rxFile);
    if (fileErr) {
      setIsError(true);
      setMessage(fileErr);
      return;
    }

    try {
      const upload = await api.uploadUrl(token, id, "prescription", rxFile);
      const putRes = await fetch(upload.uploadUrl, {
        method: "PUT",
        headers: { "content-type": rxFile.type },
        body: rxFile,
      });
      if (!putRes.ok) throw new Error("S3 upload failed");
      setMessage("Prescription uploaded.");
      triggerRefresh();
    } catch (err) {
      setIsError(true);
      setMessage(err instanceof Error ? err.message : "Upload failed");
    }
  }

  if (loading) {
    return (
      <main className="grid min-h-screen place-items-center bg-slate-50 p-6">
        <p className="text-sm font-medium text-slate-600">
          Verifying doctor session…
        </p>
      </main>
    );
  }

  if (!user || !isApprovedDoctor) {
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
            {user?.role === "DOCTOR"
              ? "Your doctor account is not yet approved. Administrator approval is enforced by the server."
              : "This page is restricted to approved clinic doctors."}
          </p>
          <div className="mt-6 flex justify-center">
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

  const count = (s?: AppointmentStatus) => {
    if (counts) return s ? counts[s] : counts.total;
    return s ? items.filter((a) => a.status === s).length : total;
  };

  const safeTotalPages = Math.max(1, totalPages);
  const safePage = Math.min(page, safeTotalPages);
  const startIndex = total === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
  const endIndex = Math.min(safePage * PAGE_SIZE, total);

  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Doctor dashboard
          </h1>
          <p className="text-sm text-slate-500">
            {user.name} · {user.specialization ?? "Clinical Practice"} ·
            Approved Doctor
          </p>
        </div>

        {message && (
          <p
            role={isError ? "alert" : "status"}
            className={`rounded-xl border p-3 text-sm ${
              isError
                ? "border-rose-200 bg-rose-50 text-rose-700"
                : "border-sky-200 bg-sky-50 text-sky-800"
            }`}
          >
            {message}
          </p>
        )}

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {[
            ["Total", count()],
            ["Booked", count("BOOKED")],
            ["Confirmed", count("CONFIRMED")],
            ["Completed", count("COMPLETED")],
            ["Cancelled", count("CANCELLED")],
          ].map(([label, n]) => (
            <div
              key={String(label)}
              className="rounded-2xl border border-slate-200 bg-white p-4"
            >
              <p className="text-xs font-semibold uppercase text-slate-500">
                {label}
              </p>
              <p className="mt-2 text-2xl font-bold text-slate-900">{n}</p>
            </div>
          ))}
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
          <label className="flex flex-1 items-center gap-2 rounded-xl border border-slate-300 bg-white px-3">
            <Search className="h-4 w-4 text-slate-400" aria-hidden="true" />
            <input
              placeholder="Search patient name or appointment ID"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              className="w-full py-2.5 text-sm outline-none"
            />
          </label>

          <select
            aria-label="Filter by appointment status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as typeof status);
              setPage(1);
            }}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
          >
            <option value="ALL">All statuses</option>
            {(["BOOKED", "CONFIRMED", "COMPLETED", "CANCELLED"] as const).map(
              (s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              )
            )}
          </select>

          <div className="flex items-center gap-2">
            <input
              type="date"
              aria-label="Filter by appointment date"
              value={dateFilter}
              onChange={(e) => {
                setDateFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            />
            {dateFilter && (
              <button
                type="button"
                onClick={() => {
                  setDateFilter("");
                  setPage(1);
                }}
                aria-label="Clear date filter"
                className="rounded-lg border border-slate-200 bg-white p-2 text-slate-500 hover:bg-slate-50"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="p-4">Patient</th>
                <th className="p-4">Date &amp; Time</th>
                <th className="p-4">Status</th>
                <th className="p-4">Actions</th>
              </tr>
            </thead>
            <tbody>
              {fetching ? (
                <tr>
                  <td colSpan={4} className="p-8 text-center text-slate-500">
                    Loading appointments…
                  </td>
                </tr>
              ) : (
                items.map((a) => (
                  <tr
                    key={a.appointmentId}
                    className="border-t border-slate-100"
                  >
                    <td className="p-4 font-medium text-slate-900">
                      {a.patientName || a.patientId}
                    </td>
                    <td className="p-4 text-slate-700">
                      {a.appointmentDate} · {a.appointmentTime}
                    </td>
                    <td className="p-4">
                      <StatusBadge status={a.status} />
                    </td>
                    <td className="p-4 space-x-3">
                      {a.status === "BOOKED" && (
                        <button
                          type="button"
                          onClick={() =>
                            handleStatus(a.appointmentId, "CONFIRMED")
                          }
                          className="font-semibold text-sky-700 hover:underline"
                        >
                          Confirm
                        </button>
                      )}
                      {a.status === "CONFIRMED" && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              handleStatus(a.appointmentId, "COMPLETED")
                            }
                            className="font-semibold text-emerald-700 hover:underline"
                          >
                            Complete
                          </button>
                          <label className="cursor-pointer font-semibold text-teal-700 hover:underline">
                            Prescription PDF
                            <input
                              type="file"
                              accept="application/pdf,.pdf"
                              className="hidden"
                              onChange={(e) => {
                                const rx = e.target.files?.[0];
                                if (rx) handlePrescription(a.appointmentId, rx);
                                e.currentTarget.value = "";
                              }}
                            />
                          </label>
                        </>
                      )}
                      {a.status !== "COMPLETED" &&
                        a.status !== "CANCELLED" && (
                          <button
                            type="button"
                            onClick={() =>
                              handleStatus(a.appointmentId, "CANCELLED")
                            }
                            className="font-semibold text-rose-700 hover:underline"
                          >
                            Cancel
                          </button>
                        )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          {!fetching && items.length === 0 && (
            <p className="p-8 text-center text-sm text-slate-500">
              No appointments match your current filters.
            </p>
          )}
        </div>

        <div className="flex flex-col items-center justify-between gap-2 sm:flex-row">
          <p className="text-xs text-slate-500">
            Showing {startIndex}–{endIndex} of {total} appointment
            {total === 1 ? "" : "s"}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 disabled:opacity-40"
            >
              Previous
            </button>
            <span className="px-2 text-sm text-slate-600">
              Page {safePage} of {safeTotalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= safeTotalPages || total === 0}
              onClick={() => setPage((p) => Math.min(safeTotalPages, p + 1))}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
