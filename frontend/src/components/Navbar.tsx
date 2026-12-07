"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogOut, Menu, Stethoscope } from "lucide-react";
import { useMediSlot } from "@/lib/session";

export function Navbar({ onMenuToggle }: { onMenuToggle: () => void }) {
  const { user, signOut } = useMediSlot();
  const router = useRouter();

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="flex h-16 items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onMenuToggle}
            aria-label="Toggle navigation menu"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>
          <Link
            href="/dashboard"
            className="flex items-center gap-2 font-bold text-slate-900"
          >
            <span className="rounded-xl bg-teal-600 p-2 text-white">
              <Stethoscope className="h-4 w-4" aria-hidden="true" />
            </span>
            MediSlot
          </Link>
        </div>
        {user && (
          <div className="flex items-center gap-3 text-sm">
            <span className="hidden sm:block">
              <b className="text-slate-900">{user.name}</b>
              <span className="ml-2 rounded-full bg-teal-50 px-2 py-0.5 text-xs font-semibold text-teal-700">
                {user.role}
              </span>
            </span>
            <button
              type="button"
              onClick={() => {
                signOut();
                router.replace("/login");
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
