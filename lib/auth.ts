import NextAuth from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { prisma } from "@/lib/db/prisma";
import { Role } from "@prisma/client";
import { z } from "zod";

// ─── Types ────────────────────────────────────────────────────────────────────

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      name?: string | null;
      email?: string | null;
      image?: string | null;
      role: Role;
      languagePref: string;
    };
  }

  interface User {
    role: Role;
    languagePref: string;
  }
}

// ─── Auth Configuration ───────────────────────────────────────────────────────

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(prisma),
  session: { strategy: "jwt" },
  pages: {
    signIn: "/login",
    error: "/login",
  },
  providers: [
    CredentialsProvider({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const parsed = z.object({
          email: z.string().email(),
          password: z.string().min(1),
        }).safeParse(credentials);

        if (!parsed.success) return null;

        // For the hackathon prototype, we use demo accounts
        // In production, replace with bcrypt password comparison
        const demoAccounts: Record<string, { id: string; name: string; email: string; role: Role; languagePref: string }> = {
          "patient@demo.com": {
            id: "demo-patient-1",
            name: "Ramila Ben",
            email: "patient@demo.com",
            role: "PATIENT",
            languagePref: "gu",
          },
          "asha@demo.com": {
            id: "demo-asha-1",
            name: "Savita ASHA",
            email: "asha@demo.com",
            role: "ASHA_WORKER",
            languagePref: "gu",
          },
          "doctor@demo.com": {
            id: "demo-doctor-1",
            name: "Dr. Mehul Patel",
            email: "doctor@demo.com",
            role: "DOCTOR",
            languagePref: "en",
          },
          "admin@demo.com": {
            id: "demo-admin-1",
            name: "Admin User",
            email: "admin@demo.com",
            role: "ADMIN",
            languagePref: "en",
          },
        };

        const account = demoAccounts[parsed.data.email];
        if (!account) return null;
        // Demo: any non-empty password works
        if (!parsed.data.password) return null;

        return account;
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
        token.languagePref = user.languagePref;
      }
      return token;
    },
    async session({ session, token }) {
      if (token && session.user) {
        session.user.id = token.id as string;
        session.user.role = token.role as Role;
        session.user.languagePref = (token.languagePref as string) ?? "gu";
      }
      return session;
    },
  },
});
