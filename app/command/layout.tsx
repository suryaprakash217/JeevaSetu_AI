import type { ReactNode } from "react";
import { Navbar } from "@/components/layout/Navbar";

export const metadata = {
  title: "Healthcare Command Center — JeevaSetu AI",
};

export default function CommandLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-900 text-white">
      <Navbar />
      <main className="max-w-[1440px] mx-auto px-4 py-5 pb-10">{children}</main>
    </div>
  );
}
