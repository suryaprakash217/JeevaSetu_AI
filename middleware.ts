import { auth } from "@/lib/auth";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const PUBLIC_PATHS = ["/", "/login", "/api/auth"];

const ROLE_ROUTES: Record<string, string[]> = {
  "/patient": ["PATIENT", "ASHA_WORKER", "DOCTOR", "ADMIN"],
  "/worker": ["ASHA_WORKER", "DOCTOR", "ADMIN"],
  "/command": ["DOCTOR", "ADMIN"],
  "/api/v1/triage": ["PATIENT", "ASHA_WORKER", "DOCTOR", "ADMIN"],
  "/api/v1/consult": ["PATIENT", "ASHA_WORKER", "DOCTOR", "ADMIN"],
  "/api/v1/inventory": ["ASHA_WORKER", "DOCTOR", "ADMIN"],
  "/api/v1/patients": ["ASHA_WORKER", "DOCTOR", "ADMIN"],
  "/api/v1/followup": ["ASHA_WORKER", "DOCTOR", "ADMIN"],
  // Copilot: clinician / worker tools only — never patient-accessible
  "/api/v1/copilot": ["ASHA_WORKER", "DOCTOR", "ADMIN"],
  // Command center
  "/api/v1/command": ["DOCTOR", "ADMIN"],
  // Clinician-only summary endpoint
  "/api/v1/consult/summary": ["ASHA_WORKER", "DOCTOR", "ADMIN"],
};

export default auth((req: NextRequest & { auth: any }) => {
  const { pathname } = req.nextUrl;

  // Allow public paths
  if (PUBLIC_PATHS.some((p) => pathname.startsWith(p))) {
    return NextResponse.next();
  }

  // Require authentication
  if (!req.auth) {
    const loginUrl = new URL("/login", req.url);
    loginUrl.searchParams.set("callbackUrl", pathname);
    return NextResponse.redirect(loginUrl);
  }

  const role = req.auth.user?.role;

  // Check role-based access
  for (const [route, allowedRoles] of Object.entries(ROLE_ROUTES)) {
    if (pathname.startsWith(route)) {
      if (!allowedRoles.includes(role)) {
        return NextResponse.redirect(new URL("/unauthorized", req.url));
      }
    }
  }

  return NextResponse.next();
});

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|public/).*)"],
};
