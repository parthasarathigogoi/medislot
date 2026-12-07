"use client";
import { useEffect } from "react";
import { useMediSlot } from "@/lib/session";
export default function AdminPage() { const { user, loading } = useMediSlot(); useEffect(() => { if (!loading && user?.role === "ADMIN") location.replace("/dashboard"); }, [loading, user]); return <main className="grid min-h-screen place-items-center bg-slate-50 p-6"><div className="max-w-md rounded-2xl border bg-white p-8 text-center"><h1 className="text-xl font-bold">Access Denied</h1><p className="mt-2 text-sm text-slate-500">This page is restricted to clinic administrators. API authorization remains enforced by the server.</p></div></main>; }
