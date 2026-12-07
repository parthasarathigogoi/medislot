"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { api, ApiError } from "@/lib/api";
import { useMediSlot } from "@/lib/session";
import {
  appointmentFormSchema,
  isNotPastDate,
  validateIdProofFile,
  validatePrescriptionFile,
} from "@/schemas/appointment";
import type { Appointment, User } from "@/types/medislot";

const SLOTS = [
  "09:00",
  "09:30",
  "10:00",
  "10:30",
  "11:00",
  "11:30",
  "14:00",
  "14:30",
  "15:00",
  "15:30",
  "16:00",
];

export default function AppointmentsPage() {
  const { user, token, loading, signOut } = useMediSlot();
  const [items, setItems] = useState<Appointment[]>([]);
  const [doctors, setDoctors] = useState<User[]>([]);
  const [doctorId, setDoctorId] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);
  const [loadedTick, setLoadedTick] = useState(-1);
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState<File | null>(null);

  const fetching = Boolean(token && loadedTick !== refreshTick);

  const triggerRefresh = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  useEffect(() => {
    if (!loading && !token) {
      location.replace("/login");
      return;
    }
    if (!token) return;

    let cancelled = false;
    const query =
      user?.role === "ADMIN"
        ? `?date=${new Date().toISOString().slice(0, 10)}&limit=100`
        : "?limit=100";

    api
      .appointments(token, query)
      .then((res) => {
        if (!cancelled) setItems(res.items);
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
        if (!cancelled) setLoadedTick(refreshTick);
      });

    if (user?.role === "PATIENT") {
      api
        .doctors(token)
        .then((res) => {
          if (!cancelled) setDoctors(res.items);
        })
        .catch((e: unknown) => {
          if (!cancelled) {
            setIsError(true);
            setMessage(
              e instanceof Error
                ? e.message
                : "Unable to load doctors directory."
            );
          }
        });
    }

    return () => {
      cancelled = true;
    };
  }, [token, loading, user?.role, refreshTick, signOut]);

  const taken = useMemo(
    () =>
      new Set(
        items
          .filter(
            (a) =>
              a.status !== "CANCELLED" &&
              a.doctorId === doctorId &&
              a.appointmentDate === date
          )
          .map((a) => a.appointmentTime)
      ),
    [items, doctorId, date]
  );

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!token || !user) return;
    setIsError(false);

    const parsed = appointmentFormSchema.safeParse({
      patientName: user.name,
      doctorId,
      appointmentDate: date,
      appointmentTime: time,
      status: "BOOKED",
    });

    if (!parsed.success) {
      setIsError(true);
      setMessage(parsed.error.issues[0]?.message ?? "Check the form.");
      return;
    }
    if (!isNotPastDate(parsed.data.appointmentDate)) {
      setIsError(true);
      setMessage("Appointment date cannot be in the past.");
      return;
    }
    if (file) {
      const fileErr = validateIdProofFile(file);
      if (fileErr) {
        setIsError(true);
        setMessage(fileErr);
        return;
      }
    }

    setBusy(true);
    setMessage("");
    try {
      const created = await api.create(token, {
        doctorId: parsed.data.doctorId,
        appointmentDate: parsed.data.appointmentDate,
        appointmentTime: parsed.data.appointmentTime,
        reason: reason.trim() || undefined,
      });
      if (file) {
        const upload = await api.uploadUrl(
          token,
          created.appointmentId,
          "id-proof",
          file
        );
        const putRes = await fetch(upload.uploadUrl, {
          method: "PUT",
          headers: { "content-type": file.type },
          body: file,
        });
        if (!putRes.ok) {
          throw new Error("Appointment booked, but ID proof S3 upload failed.");
        }
      }
      setIsError(false);
      setMessage("Appointment booked successfully.");
      setTime("");
      setReason("");
      setFile(null);
      triggerRefresh();
    } catch (err) {
      setIsError(true);
      setMessage(
        err instanceof ApiError && err.code === "SLOT_NOT_AVAILABLE"
          ? "Slot Not Available"
          : err instanceof Error
            ? err.message
            : "Unable to book."
      );
    } finally {
      setBusy(false);
    }
  }

  async function update(
    id: string,
    status: "CONFIRMED" | "COMPLETED" | "CANCELLED"
  ) {
    if (!token) return;
    if (status === "CANCELLED" && !confirm("Cancel this appointment?")) return;
    setIsError(false);
    try {
      if (status === "CANCELLED") {
        await api.cancel(token, id);
      } else {
        await api.update(token, id, { status });
      }
      setMessage(`Appointment ${status.toLowerCase()}.`);
      triggerRefresh();
    } catch (err) {
      setIsError(true);
      setMessage(err instanceof Error ? err.message : "Update failed");
    }
  }

  async function uploadPrescription(id: string, rxFile: File) {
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
      const result = await fetch(upload.uploadUrl, {
        method: "PUT",
        headers: { "content-type": rxFile.type },
        body: rxFile,
      });
      if (!result.ok) throw new Error("S3 upload failed");
      setMessage("Prescription uploaded.");
      triggerRefresh();
    } catch (err) {
      setIsError(true);
      setMessage(err instanceof Error ? err.message : "Upload failed");
    }
  }

  if (loading || !user) {
    return (
      <div className="p-8 text-sm font-medium text-slate-600">
        Loading secure session…
      </div>
    );
  }

  const isPatient = user.role === "PATIENT";

  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Appointments</h1>
          <p className="text-sm text-slate-500">
            Live appointment data and server-enforced permissions.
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

        {isPatient && (
          <form
            onSubmit={submit}
            className="rounded-2xl border border-slate-200 bg-white p-5"
          >
            <h2 className="font-bold text-slate-900">Book an appointment</h2>
            <div className="mt-4 grid gap-3 md:grid-cols-3">
              <select
                required
                aria-label="Select doctor"
                value={doctorId}
                onChange={(e) => setDoctorId(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white p-2.5 text-sm"
              >
                <option value="">Select doctor</option>
                {doctors.map((d) => (
                  <option key={d.userId} value={d.userId}>
                    {d.name}
                  </option>
                ))}
              </select>
              <input
                required
                aria-label="Appointment date"
                type="date"
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  setTime("");
                }}
                className="rounded-xl border border-slate-300 p-2.5 text-sm"
              />
              <input
                aria-label="Reason for visit"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Reason (optional)"
                className="rounded-xl border border-slate-300 p-2.5 text-sm"
              />
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-6">
              {SLOTS.map((s) => (
                <button
                  key={s}
                  type="button"
                  disabled={!doctorId || !date || taken.has(s)}
                  onClick={() => setTime(s)}
                  className={`rounded-lg border p-2 text-xs font-semibold ${
                    time === s
                      ? "border-teal-600 bg-teal-600 text-white"
                      : taken.has(s)
                        ? "border-slate-200 bg-slate-100 text-slate-400 line-through"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-teal-50"
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>

            <label className="mt-4 block text-sm font-medium text-slate-700">
              ID proof (PDF or JPG/JPEG, max 2 MB)
              <input
                type="file"
                accept="application/pdf,image/jpeg,.pdf,.jpg,.jpeg"
                onChange={(e) => {
                  const selected = e.target.files?.[0] ?? null;
                  if (selected) {
                    const err = validateIdProofFile(selected);
                    if (err) {
                      setIsError(true);
                      setMessage(err);
                      e.currentTarget.value = "";
                      return;
                    }
                  }
                  setIsError(false);
                  setMessage("");
                  setFile(selected);
                }}
                className="mt-1 block text-sm"
              />
            </label>

            <button
              type="submit"
              disabled={busy || !time}
              className="mt-4 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
            >
              {busy ? "Booking…" : "Book selected slot"}
            </button>
          </form>
        )}

        <section className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="p-4">Patient</th>
                <th className="p-4">Date &amp; time</th>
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
                    className="border-t border-slate-100"
                    key={a.appointmentId}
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
                    <td className="p-4 space-x-2">
                      {!isPatient && a.status === "BOOKED" && (
                        <button
                          type="button"
                          onClick={() => update(a.appointmentId, "CONFIRMED")}
                          className="font-semibold text-sky-700 hover:underline"
                        >
                          Confirm
                        </button>
                      )}
                      {!isPatient && a.status === "CONFIRMED" && (
                        <>
                          <button
                            type="button"
                            onClick={() => update(a.appointmentId, "COMPLETED")}
                            className="font-semibold text-emerald-700 hover:underline"
                          >
                            Complete
                          </button>
                          <label className="ml-2 cursor-pointer font-semibold text-teal-700 hover:underline">
                            Prescription
                            <input
                              type="file"
                              accept="application/pdf,.pdf"
                              className="hidden"
                              onChange={(e) => {
                                const rx = e.target.files?.[0];
                                if (rx) uploadPrescription(a.appointmentId, rx);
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
                            onClick={() => update(a.appointmentId, "CANCELLED")}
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
              No appointments to display.
            </p>
          )}
        </section>
      </div>
    </AppShell>
  );
}
