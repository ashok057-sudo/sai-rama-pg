"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import Link from "next/link";
import type { Session } from "@supabase/supabase-js";
import { supabase, isConfigured } from "@/lib/supabase";
import type { Profile, Role } from "@/lib/types";
import { ROLE_LABEL } from "@/lib/types";
import { Field, ErrorText } from "./ui";

interface AuthState {
  session: Session | null;
  profile: Profile | null;
  role: Role | null;
  loading: boolean;
  can: (roles: Role[]) => boolean;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthState>({
  session: null,
  profile: null,
  role: null,
  loading: true,
  can: () => false,
  refresh: async () => {},
});

export function useAuth(): AuthState {
  return useContext(AuthContext);
}

function LoginView() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function signIn(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const { error } = await supabase().auth.signInWithPassword({ email, password });
    if (error) setError(error.message);
    setBusy(false);
  }

  async function resetPassword() {
    if (!email) return setError("Enter your email first.");
    const { error } = await supabase().auth.resetPasswordForEmail(email);
    setError(error ? error.message : "Reset link sent. Check your email.");
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-brand-900 via-brand-800 to-brand-600 p-4">
      <div className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-brand-400/25 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -right-24 h-72 w-72 rounded-full bg-emerald-300/20 blur-3xl" />
      <div className="relative w-full max-w-sm rounded-3xl bg-white p-7 shadow-2xl ring-1 ring-white/40">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500 via-brand-600 to-brand-900 text-2xl font-bold text-white shadow-lg ring-1 ring-white/30">
            SR
          </div>
          <h1 className="text-xl font-bold text-slate-900">Sai Rama Men&apos;s PG</h1>
          <p className="text-sm text-slate-500">Management login</p>
        </div>

        {!isConfigured && (
          <div className="mb-4">
            <ErrorText>
              The database is not connected yet. Add your Supabase URL and key in the
              .env.local file, then restart the app.
            </ErrorText>
          </div>
        )}

        <form onSubmit={signIn} className="space-y-4">
          <Field label="Email">
            <input
              className="field"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="username"
              required
            />
          </Field>
          <Field label="Password">
            <input
              className="field"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
          </Field>
          {error && <ErrorText>{error}</ErrorText>}
          <button className="btn-primary w-full" disabled={busy}>
            {busy ? "Signing in…" : "Sign in"}
          </button>
        </form>

        <button onClick={resetPassword} className="mt-4 w-full text-sm text-brand-700 hover:underline">
          Forgot password?
        </button>

        <div className="mt-5 border-t border-slate-200 pt-4 text-center">
          <Link href="/inmate" className="text-sm font-medium text-brand-700 hover:underline">
            Are you an inmate? Open inmate login →
          </Link>
        </div>
      </div>
    </div>
  );
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = useCallback(async (userId: string | undefined) => {
    if (!userId) {
      setProfile(null);
      return;
    }
    const { data } = await supabase()
      .from("profiles")
      .select("id, full_name, phone, role, is_active")
      .eq("id", userId)
      .maybeSingle();
    setProfile((data as Profile) || null);
  }, []);

  useEffect(() => {
    supabase()
      .auth.getSession()
      .then(async ({ data }) => {
        setSession(data.session);
        await loadProfile(data.session?.user.id);
        setLoading(false);
      });

    const { data: sub } = supabase().auth.onAuthStateChange(async (_event, s) => {
      setSession(s);
      await loadProfile(s?.user.id);
    });
    return () => sub.subscription.unsubscribe();
  }, [loadProfile]);

  const refresh = useCallback(async () => {
    const { data } = await supabase().auth.getSession();
    setSession(data.session);
    await loadProfile(data.session?.user.id);
  }, [loadProfile]);

  const role = profile?.role ?? null;
  const can = (roles: Role[]) => Boolean(role && roles.includes(role));

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center text-slate-500">Loading…</div>
    );
  }

  if (!session) return <LoginView />;

  if (!profile) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-gradient-to-br from-brand-900 via-brand-800 to-brand-600 p-6 text-center">
        <p className="text-lg font-semibold">Your account has no staff profile yet.</p>
        <p className="text-sm text-slate-600">
          Ask the owner to set your role in the staff list, then sign in again.
        </p>
        <button className="btn-ghost" onClick={() => supabase().auth.signOut()}>
          Sign out
        </button>
      </div>
    );
  }

  return (
    <AuthContext.Provider value={{ session, profile, role, loading, can, refresh }}>
      {children}
    </AuthContext.Provider>
  );
}

export function RoleBadge({ role }: { role: Role | null }) {
  return <span className="text-xs text-slate-500">{role ? ROLE_LABEL[role] : ""}</span>;
}
