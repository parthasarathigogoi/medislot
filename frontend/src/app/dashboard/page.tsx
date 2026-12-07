"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarPlus, Search, X } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import {
  api,
  ApiError,
  type AppointmentStatusCounts,
} from "@/lib/api";
import { getTotalPages } from "@/lib/appointmentFilters";
import { useMediSlot } from "@/lib/session";
import type { Appointment, AppointmentStatus } from "@/types/medislot";

const PAGE_SIZE = 10;

export default function DashboardPage() {
  const { user, token, loading, signOut } = useMediSlot();
  const [items, setItems] = useState<Appointment[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [counts, setCounts] = useState<AppointmentStatusCounts | null>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"ALL" | AppointmentStatus>("ALL");
  const [dateFilter, setDateFilter] = useState("");
  const [page, setPage] = useState(1);

  const params = new URLSearchParams();
  params.set("page", String(page));
  params.set("limit", String(PAGE_SIZE));
  if (query.trim()) params.set("search", query.trim());
  if (status !== "ALL") params.set("status", status);
  if (user?.role === "ADMIN") {
    params.set("date", dateFilter || new Date().toISOString().slice(0, 10));
  } else if (dateFilter) {
    params.set("date", dateFilter);
  }

  const queryStr = `?${params.toString()}`;
  const requestKey = token ? `${token}:${queryStr}` : null;
  const fetching = Boolean(requestKey && loadedKey !== requestKey);

  useEffect(() => {
    if (!loading && !token) {
      location.replace("/login");
      return;
    }
    if (!token || !requestKey) return;

    let cancelled = false;
    api
      .appointments(token, queryStr)
      .then((res) => {
        if (cancelled) return;
        setError("");
        setItems(res.items);
        const resolvedTotal = res.total ?? res.items.length;
        setTotal(resolvedTotal);
        setTotalPages(res.totalPages || getTotalPages(resolvedTotal, PAGE_SIZE));
        setCounts(res.counts ?? null);
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        if (e instanceof ApiError && e.status === 401) {
          signOut();
          location.replace("/login");
        } else {
          setError(
            e instanceof Error ? e.message : "Failed to load appointments."
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadedKey(requestKey);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [token, loading, queryStr, requestKey, signOut]);

  const count = (s?: AppointmentStatus) => {
    if (counts) return s ? counts[s] : counts.total;
    return s ? items.filter((a) => a.status === s).length : total;
  };

  if (loading || !user) {
    return (
      <div className="p-8 text-sm font-medium text-slate-600">
        Loading secure session…
      </div>
    );
  }

  const safeTotalPages = Math.max(1, totalPages);
  const safePage = Math.min(page, safeTotalPages);
  const startIndex = total === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
  const endIndex = Math.min(safePage * PAGE_SIZE, total);

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              Appointment dashboard
            </h1>
            <p className="text-sm text-slate-500">
              {user.role} view · live API data
            </p>
          </div>
          <Link
            href="/appointments"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-700"
          >
            <CalendarPlus className="h-4 w-4" />
            Appointment
          </Link>
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700"
          >
            {error}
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
              placeholder="Search by patient name or appointment ID"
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
                <th className="p-4">Appointment</th>
                <th className="p-4">Date &amp; Time</th>
                <th className="p-4">Status</th>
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
                    <td className="p-4 font-mono text-xs text-slate-600">
                      {a.appointmentId}
                    </td>
                    <td className="p-4 text-slate-700">
                      {a.appointmentDate} · {a.appointmentTime}
                    </td>
                    <td className="p-4">
                      <StatusBadge status={a.status} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          {!fetching && items.length === 0 && (
            <p className="p-8 text-center text-sm text-slate-500">
              No appointments match your current search or filters.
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
