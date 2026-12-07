import { CheckCircle2, Clock, ShieldCheck, XCircle } from "lucide-react";
import type { AppointmentStatus } from "@/types/medislot";

interface StatusBadgeProps {
  status: AppointmentStatus;
}

const STATUS_STYLES: Record<
  AppointmentStatus,
  {
    label: string;
    classes: string;
    Icon: typeof Clock;
  }
> = {
  PENDING: {
    label: "Pending",
    classes: "bg-amber-50 text-amber-700 ring-amber-600/20",
    Icon: Clock,
  },
  CONFIRMED: {
    label: "Confirmed",
    classes: "bg-sky-50 text-sky-700 ring-sky-600/20",
    Icon: ShieldCheck,
  },
  COMPLETED: {
    label: "Completed",
    classes: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
    Icon: CheckCircle2,
  },
  CANCELLED: {
    label: "Cancelled",
    classes: "bg-rose-50 text-rose-700 ring-rose-600/20",
    Icon: XCircle,
  },
};

export function StatusBadge({ status }: StatusBadgeProps) {
  const { label, classes, Icon } = STATUS_STYLES[status];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${classes}`}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {label}
    </span>
  );
}
