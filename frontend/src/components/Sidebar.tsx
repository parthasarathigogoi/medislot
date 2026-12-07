"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarPlus,
  LayoutDashboard,
  ShieldAlert,
  Stethoscope,
  X,
} from "lucide-react";
import { useMediSlot } from "@/lib/session";

export function Sidebar({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const path = usePathname();
  const { user } = useMediSlot();
  const normalizedPath = path?.replace(/\/$/, "") || "/";

  const nav =
    user?.role === "ADMIN"
      ? [
          { href: "/admin", label: "Admin Console", Icon: ShieldAlert },
          { href: "/dashboard", label: "Clinic Schedule", Icon: LayoutDashboard },
          { href: "/appointments", label: "Appointments", Icon: CalendarPlus },
        ]
      : user?.role === "DOCTOR"
        ? [
            { href: "/doctor", label: "Doctor Dashboard", Icon: Stethoscope },
            { href: "/appointments", label: "Appointments", Icon: CalendarPlus },
          ]
        : [
            { href: "/dashboard", label: "Dashboard", Icon: LayoutDashboard },
            { href: "/appointments", label: "Appointments", Icon: CalendarPlus },
          ];

  const content = (
    <div className="space-y-2 p-4">
      <div className="mb-4 flex items-center justify-between lg:hidden">
        <span className="text-sm font-bold text-slate-900">Navigation</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close navigation menu"
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
        >
          <X className="h-5 w-5" />
        </button>
      </div>
      <nav aria-label="Main navigation" className="space-y-1.5">
        {nav.map(({ href, label, Icon }) => {
          const active = normalizedPath === href;
          return (
            <Link
              key={href}
              href={href}
              onClick={onClose}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                active
                  ? "bg-teal-50 text-teal-700 ring-1 ring-teal-600/20"
                  : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {label}
            </Link>
          );
        })}
      </nav>
    </div>
  );

  return (
    <>
      <aside className="hidden w-56 shrink-0 border-r border-slate-200 bg-white lg:block">
        {content}
      </aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            aria-label="Close menu"
            className="absolute inset-0 bg-slate-900/40"
            onClick={onClose}
          />
          <aside className="relative h-full w-64 border-r border-slate-200 bg-white shadow-xl">
            {content}
          </aside>
        </div>
      )}
    </>
  );
}
