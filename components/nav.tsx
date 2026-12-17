"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "./auth";
import { branchLabel, useBranch } from "./branch";
import { cx } from "@/lib/format";
import type { Role } from "@/lib/types";

const LINKS: { href: string; label: string; icon: string; roles: Role[]; mobile?: boolean }[] = [
  { href: "/", label: "Dashboard", icon: "▣", roles: ["owner", "manager", "accountant", "staff"], mobile: true },
  { href: "/rooms", label: "Rooms & Beds", icon: "▤", roles: ["owner", "manager", "accountant", "staff"], mobile: true },
  { href: "/inmates", label: "Inmates", icon: "☺", roles: ["owner", "manager", "accountant", "staff"], mobile: true },
  { href: "/payments", label: "Rent & Payments", icon: "₹", roles: ["owner", "manager", "accountant"] },
  { href: "/expenses", label: "Expenses", icon: "▦", roles: ["owner", "accountant", "manager"] },
  { href: "/finance", label: "Income & Profit", icon: "◔", roles: ["owner", "accountant"], mobile: true },
  { href: "/mess", label: "Food & Mess", icon: "◍", roles: ["owner", "manager", "staff"] },
  { href: "/complaints", label: "Complaints", icon: "✎", roles: ["owner", "manager", "accountant", "staff"] },
  { href: "/vacating", label: "Vacating", icon: "⤺", roles: ["owner", "manager"] },
  { href: "/reports", label: "Reports", icon: "⇩", roles: ["owner", "manager", "accountant"] },
  { href: "/settings", label: "Settings", icon: "⚙", roles: ["owner", "manager"] },
];

function isActive(path: string, href: string) {
  return path === href || (href !== "/" && path.startsWith(href + "/"));
}

export function Nav() {
  const path = usePathname();
  const { profile, role } = useAuth();
  const { branches, branchId, setBranchId } = useBranch();
  const [open, setOpen] = useState(false);
  const showBranchPicker = branches.length > 1;

  const visible = LINKS.filter((l) => role && l.roles.includes(role));
  const mobile = visible.filter((l) => l.mobile).slice(0, 5);

  async function signOut() {
    await supabase().auth.signOut();
  }

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="no-print hidden w-60 shrink-0 flex-col bg-gradient-to-b from-brand-900 via-brand-900 to-brand-800 text-white shadow-xl md:flex">
        <div className="flex items-center gap-2.5 border-b border-white/10 px-4 py-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 text-sm font-bold text-white ring-1 ring-white/25">
            SR
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold leading-tight text-white">Sai Rama Men&apos;s PG</p>
            <p className="text-xs text-brand-100/70">Management</p>
          </div>
        </div>
        {showBranchPicker && (
          <div className="border-b border-white/10 px-3 py-2">
            <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-brand-100/70">Branch</label>
            <select
              className="field py-1.5 text-sm"
              value={branchId || ""}
              onChange={(e) => setBranchId(e.target.value)}
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>{branchLabel(b, branches)}</option>
              ))}
            </select>
          </div>
        )}
        <nav className="flex-1 space-y-1 overflow-y-auto p-2">
          {visible.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className={cx(
                "flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition",
                isActive(path, l.href)
                  ? "bg-white/15 text-white shadow-sm ring-1 ring-white/10"
                  : "text-brand-50/75 hover:bg-white/10 hover:text-white",
              )}
            >
              <span className="w-4 text-center">{l.icon}</span>
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="border-t border-white/10 p-3">
          <p className="truncate text-sm font-semibold text-white">{profile?.full_name}</p>
          <p className="text-xs text-brand-100/70">{role ? role.charAt(0).toUpperCase() + role.slice(1) : ""}</p>
          <button onClick={signOut} className="mt-1 text-xs text-brand-100/80 hover:text-red-200">
            Sign out
          </button>
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="no-print sticky top-0 z-30 flex w-full shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-2.5 md:hidden">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-brand-500 to-brand-800 text-xs font-bold text-white">
            SR
          </div>
          <span className="truncate text-sm font-bold">Sai Rama PG</span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {showBranchPicker && (
            <select
              className="field max-w-[8rem] py-1 text-xs"
              value={branchId || ""}
              onChange={(e) => setBranchId(e.target.value)}
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>{branchLabel(b, branches)}</option>
              ))}
            </select>
          )}
          <button
            onClick={() => setOpen((v) => !v)}
            aria-label="Open menu"
            className="rounded-lg px-2 py-1 text-lg leading-none text-slate-600"
          >
            ☰
          </button>
        </div>
      </header>

      {open && (
        <div className="no-print w-full shrink-0 border-b border-slate-200 bg-white p-3 md:hidden">
          <div className="grid grid-cols-2 gap-2">
            {visible.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                onClick={() => setOpen(false)}
                className={cx(
                  "rounded-lg border px-3 py-2 text-sm",
                  isActive(path, l.href) ? "border-brand-500 bg-brand-50 font-semibold text-brand-800" : "border-slate-200",
                )}
              >
                {l.label}
              </Link>
            ))}
          </div>
          <button onClick={signOut} className="mt-3 text-sm text-red-600">
            Sign out ({profile?.full_name})
          </button>
        </div>
      )}

      {/* Mobile bottom nav */}
      <nav className="no-print fixed inset-x-0 bottom-0 z-40 flex border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden">
        {mobile.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            className={cx(
              "flex min-w-0 flex-1 flex-col items-center gap-0.5 overflow-hidden py-2 text-[11px]",
              isActive(path, l.href) ? "font-semibold text-brand-700" : "text-slate-500",
            )}
          >
            <span className="text-base leading-none">{l.icon}</span>
            <span className="max-w-full truncate">{l.label.split(" ")[0]}</span>
          </Link>
        ))}
      </nav>
    </>
  );
}
