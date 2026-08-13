"use client";

import Link from "next/link";
import { useSession, signOut } from "next-auth/react";
import { usePathname } from "next/navigation";
import { useAppStore } from "@/lib/store/app-store";
import { SUPPORTED_LOCALES } from "@/lib/utils/i18n";
import { cn } from "@/lib/utils/helpers";
import {
  Heart,
  Users,
  Package,
  BarChart3,
  LogOut,
  Wifi,
  WifiOff,
  Sparkles,
  FlaskConical,
} from "lucide-react";

interface NavLink {
  href: string;
  label: string;
  icon: React.ElementType;
  roles: string[];
}

const NAV_LINKS: NavLink[] = [
  { href: "/patient",        label: "Triage",    icon: Heart,         roles: ["PATIENT", "ASHA_WORKER", "DOCTOR", "ADMIN"] },
  { href: "/worker/copilot", label: "Copilot",   icon: Sparkles,      roles: ["ASHA_WORKER", "DOCTOR", "ADMIN"] },
  { href: "/worker",         label: "Patients",  icon: Users,         roles: ["ASHA_WORKER", "DOCTOR", "ADMIN"] },
  { href: "/worker/stock",   label: "Stock",     icon: FlaskConical,  roles: ["ASHA_WORKER", "DOCTOR", "ADMIN"] },
  { href: "/command",        label: "Command",   icon: BarChart3,     roles: ["DOCTOR", "ADMIN"] },
];

export function Navbar() {
  const { data: session } = useSession();
  const pathname = usePathname();
  const { locale, setLocale, isOnline, offlineQueue } = useAppStore();
  const role = session?.user?.role ?? "PATIENT";

  const visibleLinks = NAV_LINKS.filter((l) => l.roles.includes(role));

  return (
    <nav className="sticky top-0 z-50 bg-blue-700 text-white shadow-lg">
      <div className="max-w-7xl mx-auto px-4">
        <div className="flex items-center justify-between h-14">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-2 font-bold text-lg">
            <Heart className="w-6 h-6 text-red-300" />
            <span className="hidden sm:inline">JeevaSetu AI</span>
            <span className="sm:hidden">JSA</span>
          </Link>

          {/* Nav links */}
          <div className="flex items-center gap-1">
            {visibleLinks.map((link) => {
              const isActive = pathname === link.href ||
                (link.href !== "/" && pathname.startsWith(link.href));
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={cn(
                    "flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors tap-target",
                    isActive ? "bg-white/20 text-white" : "hover:bg-blue-600"
                  )}
                >
                  <link.icon className="w-4 h-4" />
                  <span className="hidden md:inline">{link.label}</span>
                  {link.href === "/worker/copilot" && (
                    <span className="hidden md:inline text-xs bg-yellow-400 text-yellow-900 px-1.5 py-0.5 rounded-full font-bold ml-0.5 leading-none">AI</span>
                  )}
                </Link>
              );
            })}
          </div>

          {/* Right side */}
          <div className="flex items-center gap-2">
            {/* Offline indicator */}
            {!isOnline ? (
              <span className="flex items-center gap-1 text-xs bg-orange-500 px-2 py-1 rounded-full">
                <WifiOff className="w-3 h-3" />
                {offlineQueue.length > 0 && <span>{offlineQueue.length}</span>}
              </span>
            ) : (
              <Wifi className="w-4 h-4 text-blue-300" />
            )}

            {/* Language selector */}
            <select
              value={locale}
              onChange={(e) => setLocale(e.target.value as any)}
              className="bg-blue-600 text-white text-xs rounded px-2 py-1 border border-blue-500 focus:outline-none"
              aria-label="Select language"
            >
              {SUPPORTED_LOCALES.map((l) => (
                <option key={l.value} value={l.value}>
                  {l.nativeLabel}
                </option>
              ))}
            </select>

            {/* User info + logout */}
            {session && (
              <button
                onClick={() => signOut({ callbackUrl: "/login" })}
                className="flex items-center gap-1.5 px-2 py-1.5 rounded-md text-sm hover:bg-blue-600 transition-colors"
                title="Sign out"
              >
                <LogOut className="w-4 h-4" />
                <span className="hidden md:inline text-xs">{session.user.name?.split(" ")[0]}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </nav>
  );
}
