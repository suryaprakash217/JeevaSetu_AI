"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { Heart, Loader2, Eye, EyeOff } from "lucide-react";

const DEMO_ACCOUNTS = [
  { email: "patient@demo.com", role: "Patient", color: "bg-blue-50 border-blue-200 text-blue-700" },
  { email: "asha@demo.com", role: "ASHA Worker", color: "bg-green-50 border-green-200 text-green-700" },
  { email: "doctor@demo.com", role: "Doctor", color: "bg-purple-50 border-purple-200 text-purple-700" },
  { email: "admin@demo.com", role: "Admin", color: "bg-orange-50 border-orange-200 text-orange-700" },
];

export default function LoginPage() {
  const router = useRouter();
  const params = useSearchParams();
  const callbackUrl = params.get("callbackUrl") ?? "/patient";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("demo");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const result = await signIn("credentials", {
      email,
      password,
      redirect: false,
    });

    if (result?.ok) {
      // Redirect based on role (server will handle via middleware)
      router.push(callbackUrl);
    } else {
      setError("Invalid credentials. Use a demo account below.");
      setLoading(false);
    }
  }

  function loginAsDemoUser(demoEmail: string) {
    setEmail(demoEmail);
    setPassword("demo");
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-600 to-indigo-700 flex items-center justify-center px-4">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-white rounded-full shadow-lg mb-4">
            <Heart className="w-8 h-8 text-red-500" />
          </div>
          <h1 className="text-3xl font-bold text-white">JeevaSetu AI</h1>
          <p className="text-blue-200 mt-1">Agentic Rural Healthcare Access Platform</p>
          <p className="text-blue-300 text-sm mt-1">જીવાસેતુ AI — ગ્રામીણ આરોગ્ય સુવિધા</p>
        </div>

        {/* Login card */}
        <div className="bg-white rounded-2xl shadow-xl p-8">
          <h2 className="text-xl font-semibold text-gray-800 mb-6 text-center">Sign In</h2>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full border border-gray-300 rounded-xl px-4 py-3 text-base focus:outline-none focus:ring-2 focus:ring-blue-400"
                placeholder="your@email.com"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="w-full border border-gray-300 rounded-xl px-4 py-3 pr-12 text-base focus:outline-none focus:ring-2 focus:ring-blue-400"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
            </div>

            {error && (
              <p className="text-sm text-red-600 bg-red-50 px-3 py-2 rounded-lg">{error}</p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 text-white font-semibold py-3.5 rounded-xl transition-colors tap-target flex items-center justify-center gap-2"
            >
              {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : null}
              {loading ? "Signing in…" : "Sign In"}
            </button>
          </form>

          {/* Demo accounts */}
          <div className="mt-6 pt-6 border-t border-gray-100">
            <p className="text-xs text-center text-gray-500 mb-3 font-medium">DEMO ACCOUNTS (any password)</p>
            <div className="grid grid-cols-2 gap-2">
              {DEMO_ACCOUNTS.map((account) => (
                <button
                  key={account.email}
                  onClick={() => loginAsDemoUser(account.email)}
                  className={`px-3 py-2 rounded-lg border text-xs font-medium transition-colors hover:opacity-80 tap-target ${account.color}`}
                >
                  {account.role}
                </button>
              ))}
            </div>
            <p className="text-xs text-center text-gray-400 mt-2">Click a role to pre-fill credentials</p>
          </div>
        </div>

        <p className="text-center text-blue-300 text-xs mt-6">
          Hackathon Prototype · Not for clinical use
        </p>
      </div>
    </div>
  );
}
