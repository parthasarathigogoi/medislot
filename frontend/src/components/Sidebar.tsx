"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarPlus,
  LayoutDashboard,
  Shield,
  X,
} from "lucide-react";
import { useMediSlot } from "@/lib/session";
import type { UserRole } from "@/types/medislot";

interface SidebarProps {
  open: boolean;
  onClose: () => void;
}

const NAV_ITEMS = [
  {
    href: "/dashboard",
    label: "Dashboard",
    icon: LayoutDashboard,
  },
  {
    href: "/appointments",
    label: "Appointments",
    icon: CalendarPlus,
  },
];

const ROLES: UserRole[] = ["PATIENT", "DOCTOR", "ADMIN"];

export function Sidebar({ open, onClose }: SidebarProps) {
  const pathname = usePathname();
  const { currentUser, switchRolePreview } = useMediSlot();

  const normalizedPath = pathname?.replace(/\/$/, "") || "/";

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-white px-4 py-6">
      <div className="space-y-6">
        <div className="flex items-center justify-between lg:hidden">
          <span className="text-sm font-bold text-slate-900">Navigation</span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="space-y-1.5" aria-label="Main navigation">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const isActive = normalizedPath === href;
            return (
              <Link
                key={href}
                href={href}
                onClick={onClose}
                className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                  isActive
                    ? "bg-teal-50 text-teal-700 ring-1 ring-teal-600/20"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                {label}
              </Link>
            );
          })}
        </nav>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 md:hidden">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Role Preview
          </p>
          <div className="grid grid-cols-3 gap-1.5">
            {ROLES.map((role) => (
              <button
                key={role}
                type="button"
                onClick={() => switchRolePreview(role)}
                className={`rounded-md px-2 py-1.5 text-[11px] font-semibold ${
                  currentUser.role === role
                    ? "bg-teal-600 text-white"
                    : "bg-white text-slate-600 ring-1 ring-slate-200"
                }`}
              >
                {role}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
          <Shield className="h-4 w-4 text-teal-600" aria-hidden="true" />
          AWS Region: ap-south-1
        </div>
        <p className="mt-1 text-xs leading-relaxed text-slate-500">
          Hour 1 UI Preview. Slot uniqueness uses atomic DynamoDB{" "}
          <span className="font-mono text-[11px] text-slate-700">slotKey</span>{" "}
          locks in Hour 2.
        </p>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white lg:block">
        {sidebarContent}
      </aside>

      {open && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={onClose}
            aria-hidden="true"
          />
          <aside className="relative z-50 w-72 max-w-[85vw] border-r border-slate-200 bg-white shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
