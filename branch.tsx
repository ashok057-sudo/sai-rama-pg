"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "./auth";
import type { Branch } from "@/lib/types";

const STORE_KEY = "srpg-branch";

interface BranchState {
  branches: Branch[];
  branchId: string | null;
  branch: Branch | null;
  loading: boolean;
  setBranchId: (id: string) => void;
  reload: () => Promise<void>;
}

const BranchContext = createContext<BranchState>({
  branches: [],
  branchId: null,
  branch: null,
  loading: true,
  setBranchId: () => {},
  reload: async () => {},
});

export function useBranch(): BranchState {
  return useContext(BranchContext);
}

export function BranchProvider({ children }: { children: React.ReactNode }) {
  const { session } = useAuth();
  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchId, setBranchIdState] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    const { data, error } = await supabase()
      .from("branches")
      .select("id, name, address, phone, is_active")
      .order("created_at");
    if (error) setError(error.message);
    const list = ((data || []) as Branch[]).filter((b) => b.is_active);
    setBranches(list);
    setBranchIdState((current) => {
      if (current && list.some((b) => b.id === current)) return current;
      const saved = typeof window !== "undefined" ? window.localStorage.getItem(STORE_KEY) : null;
      if (saved && list.some((b) => b.id === saved)) return saved;
      return list[0]?.id ?? null;
    });
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!session) return;
    reload();
  }, [session, reload]);

  const setBranchId = useCallback((id: string) => {
    setBranchIdState(id);
    if (typeof window !== "undefined") window.localStorage.setItem(STORE_KEY, id);
  }, []);

  const branch = branches.find((b) => b.id === branchId) || null;

  if (loading) {
    return <div className="flex min-h-screen items-center justify-center text-slate-500">Loading…</div>;
  }

  if (branches.length === 0) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-brand-50 p-6">
        <div className="max-w-md rounded-xl bg-white p-5 text-center shadow">
          <p className="text-lg font-semibold">No branch found</p>
          <p className="mt-2 text-sm text-slate-600">
            {error || "Run files/branches-update.sql in the Supabase SQL Editor, then reload this page."}
          </p>
        </div>
      </div>
    );
  }

  return (
    <BranchContext.Provider value={{ branches, branchId, branch, loading, setBranchId, reload }}>
      {children}
    </BranchContext.Provider>
  );
}
