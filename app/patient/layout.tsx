import type { ReactNode } from "react";
import { Navbar } from "@/components/layout/Navbar";

export default function PatientLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-50">
      <Navbar />
      <main className="max-w-2xl mx-auto px-4 py-6">{children}</main>
    </div>
  );
}
