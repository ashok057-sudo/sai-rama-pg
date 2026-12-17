"use client";

import React, { type ReactNode } from "react";

export function Card({
  children,
  className = "",
  title,
  action,
}: {
  children: ReactNode;
  className?: string;
  title?: string;
  action?: ReactNode;
}) {
  return (
    <div className={"card " + className}>
      {(title || action) && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          {title && <h2 className="text-base font-semibold text-slate-800">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </div>
  );
}

export function Stat({
  label,
  value,
  hint,
  tone = "default",
  icon,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  tone?: "default" | "good" | "bad" | "warn";
  icon?: string;
}) {
  const toneClass =
    tone === "good"
      ? "text-brand-700"
      : tone === "bad"
        ? "text-red-600"
        : tone === "warn"
          ? "text-amber-600"
          : "text-slate-900";
  const chipClass =
    tone === "good" ? "bg-brand-50 text-brand-700"
      : tone === "bad" ? "bg-red-50 text-red-600"
        : tone === "warn" ? "bg-amber-50 text-amber-600"
          : "bg-slate-100 text-slate-600";
  return (
    <div className="card flex items-start gap-3">
      {icon && (
        <span
          className={"flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-base " + chipClass}
          aria-hidden
        >
          {icon}
        </span>
      )}
      <div className="min-w-0">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
        <p className={"mt-1 break-words text-lg font-bold leading-tight sm:text-2xl " + toneClass}>{value}</p>
        {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
      </div>
    </div>
  );
}

export function BrandMark({ size = "md" }: { size?: "sm" | "md" | "lg" }) {
  const cls =
    size === "sm" ? "h-8 w-8 rounded-lg text-xs"
      : size === "lg" ? "h-14 w-14 rounded-2xl text-2xl"
        : "h-9 w-9 rounded-xl text-sm";
  return (
    <div
      className={
        "flex shrink-0 items-center justify-center bg-gradient-to-br from-brand-500 via-brand-600 to-brand-900 font-bold text-white shadow-sm ring-1 ring-white/25 " +
        cls
      }
    >
      SR
    </div>
  );
}

export function Badge({
  children,
  tone = "slate",
}: {
  children: ReactNode;
  tone?: "slate" | "green" | "red" | "amber" | "blue" | "grey";
}) {
  const map: Record<string, string> = {
    slate: "bg-slate-100 text-slate-700",
    green: "bg-brand-100 text-brand-800",
    red: "bg-red-100 text-red-700",
    amber: "bg-amber-100 text-amber-800",
    blue: "bg-blue-100 text-blue-700",
    grey: "bg-slate-200 text-slate-600",
  };
  return (
    <span className={"inline-flex rounded-full px-2 py-0.5 text-xs font-semibold " + map[tone]}>
      {children}
    </span>
  );
}

export function Field({
  label,
  children,
  hint,
  required,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
  required?: boolean;
}) {
  return (
    <label className="block">
      <span className="label">
        {label} {required && <span className="text-red-500">*</span>}
      </span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  wide?: boolean;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-0 sm:items-center sm:p-4">
      <div
        className={
          "max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-xl " +
          (wide ? "sm:max-w-3xl" : "sm:max-w-lg")
        }
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-semibold">{title}</h3>
          <button onClick={onClose} className="rounded-lg px-2 py-1 text-slate-500 hover:bg-slate-100">
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Spinner({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex items-center gap-2 p-6 text-sm text-slate-500">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-brand-500 border-t-transparent" />
      {label}
    </div>
  );
}

export function Empty({ text }: { text: string }) {
  return <div className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">{text}</div>;
}

export function ErrorText({ children }: { children: ReactNode }) {
  if (!children) return null;
  return <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{children}</p>;
}

export function TableWrap({ children }: { children: ReactNode }) {
  return (
          <div className="-mx-3 overflow-x-auto px-3 sm:mx-0 sm:px-0">
      <table className="min-w-full divide-y divide-slate-200">{children}</table>
    </div>
  );
}
