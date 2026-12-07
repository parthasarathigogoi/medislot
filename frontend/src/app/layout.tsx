import type { Metadata } from "next";
import { MediSlotProvider } from "@/lib/session";
import "./globals.css";

export const metadata: Metadata = {
  title: "MediSlot | Mini Doctor Appointment System",
  description:
    "Cloud-native doctor appointment scheduling portal with conflict-free slot reservation.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full bg-slate-50 text-slate-900">
        <MediSlotProvider>{children}</MediSlotProvider>
      </body>
    </html>
  );
}
