"use client";

import { useEffect } from "react";
import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { useMediSlot } from "@/lib/session";

export default function AdminPage() {
  const { user, loading } = useMediSlot();

  useEffect(() => {
    if (!loading && user?.role === "ADMIN") {
      location.replace("/dashboard");
    }
  }, [loading, user]);

  if (loading) {
    return (
      <main className="grid min-h-screen place-items-center bg-slate-50 p-6">
        <p className="text-sm font-medium text-slate-600">
          Verifying administrator access…
        </p>
      </main>
    );
  }

  return (
    <main className="grid min-h-screen place-items-center bg-slate-50 p-6">
      <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
          <ShieldAlert className="h-6 w-6" aria-hidden="true" />
        </span>
        <h1 className="mt-4 text-xl font-bold text-slate-900">Access Denied</h1>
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
