"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  LogOut,
  Menu,
  Stethoscope,
  User as UserIcon,
} from "lucide-react";
import { useMediSlot } from "@/lib/session";
import type { UserRole } from "@/types/medislot";

interface NavbarProps {
  onMenuToggle: () => void;
}

const ROLES: UserRole[] = ["PATIENT", "DOCTOR", "ADMIN"];

export function Navbar({ onMenuToggle }: NavbarProps) {
  const router = useRouter();
  const { currentUser, switchRolePreview, signOut } = useMediSlot();

  const handleSignOut = () => {
    signOut();
    router.push("/login");
  };

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onMenuToggle}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 lg:hidden"
            aria-label="Toggle navigation menu"
          >
            <Menu className="h-5 w-5" />
          </button>

          <Link
            href="/dashboard"
            className="flex items-center gap-2.5 text-slate-900"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-600 text-white shadow-sm">
              <Stethoscope className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <span className="block text-base font-bold tracking-tight">
                MediSlot
              </span>
              <span className="hidden text-[11px] font-medium text-slate-500 sm:block">
                Clinical Appointment Portal
              </span>
            </div>
          </Link>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1 md:flex">
            <span className="px-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Preview
            </span>
            {ROLES.map((role) => {
              const active = currentUser.role === role;
              return (
                <button
                  key={role}
                  type="button"
                  onClick={() => switchRolePreview(role)}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                    active
                      ? "bg-teal-600 text-white shadow-xs"
                      : "text-slate-600 hover:bg-white hover:text-slate-900"
                  }`}
                >
                  {role}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2.5 rounded-full border border-slate-200 bg-slate-50 py-1 pl-2 pr-3">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-teal-100 text-teal-700">
              <UserIcon className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="hidden text-left sm:block">
              <p className="text-xs font-semibold leading-tight text-slate-800">
                {currentUser.name}
              </p>
              <p className="flex items-center gap-1 text-[11px] leading-tight text-teal-700">
                <Activity className="h-3 w-3" aria-hidden="true" />
                {currentUser.role}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 hover:text-slate-900"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        </div>
      </div>
    </header>
  );
}
