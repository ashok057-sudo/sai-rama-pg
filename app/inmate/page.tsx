"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { Badge, Card, Empty, ErrorText, Field, Spinner, Stat, TableWrap } from "@/components/ui";
import { dateLabel, inr, monthLabel } from "@/lib/format";
import { COMPLAINT_LABEL } from "@/lib/types";

const TOKEN_KEY = "srpg-inmate-token";

interface PortalInmate {
  id: string;
  code: string | null;
  full_name: string;
  mobile: string;
  monthly_rent: number;
  advance_paid: number;
  join_date: string;
  status: "active" | "vacated";
  due_day: number;
  sharing_capacity: number | null;
  room_number: string | null;
  floor: number | null;
  branch_name: string | null;
  branch_address: string | null;
  hostel_name: string;
  hostel_address: string;
  hostel_phone: string;
}

interface PortalInvoice {
  id: string;
  period_month: string;
  due_date: string;
  rent_amount: number;
  carry_forward: number;
  amount_paid: number;
  balance: number;
  pending_amount: number;
  status: "pending" | "partial" | "paid";
}

interface PortalPayment {
  id: string;
  receipt_no: string | null;
  amount: number;
  method: string;
  paid_on: string;
  reference: string | null;
  period_month: string | null;
  rent_amount: number | null;
  carry_forward: number | null;
  amount_paid: number | null;
  balance: number | null;
  due_date: string | null;
  received_by: string | null;
}

interface PortalComplaint {
  id: string;
  category: string;
  description: string;
  status: "new" | "in_progress" | "completed";
  resolution: string | null;
  resolved_on: string | null;
  created_at: string;
}

interface PortalData {
  ok: boolean;
  inmate: PortalInmate;
  invoices: PortalInvoice[];
  payments: PortalPayment[];
  complaints?: PortalComplaint[];
}

function friendlyError(message: string): string {
  if (/function|schema cache|inmate_portal/i.test(message)) {
    return "Inmate login is not switched on yet. Ask the office to run the new database file.";
  }
  return message;
}

export default function InmatePortalPage() {
  const [checking, setChecking] = useState(true);
  const [data, setData] = useState<PortalData | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [mobile, setMobile] = useState("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [receipt, setReceipt] = useState<PortalPayment | null>(null);
  const [cCategory, setCCategory] = useState("water");
  const [cText, setCText] = useState("");
  const [cBusy, setCBusy] = useState(false);
  const [cError, setCError] = useState("");
  const [cNotice, setCNotice] = useState("");

  async function loadData(t: string, showError = true): Promise<boolean> {
    const { data: res, error: err } = await supabase().rpc("inmate_portal_data", { p_token: t });
    if (err) {
      if (showError) setError(friendlyError(err.message));
      return false;
    }
    const d = res as PortalData | null;
    if (!d?.ok || !d.inmate) {
      if (showError) setError("Your login has expired. Please sign in again.");
      return false;
    }
    setData(d);
    setToken(t);
    return true;
  }

  useEffect(() => {
    const saved = typeof window !== "undefined" ? window.localStorage.getItem(TOKEN_KEY) : null;
    if (!saved) {
      setChecking(false);
      return;
    }
    (async () => {
      const ok = await loadData(saved, false);
      if (!ok) window.localStorage.removeItem(TOKEN_KEY);
      setChecking(false);
    })();
  }, []);

  async function signIn(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    if (!/^\d{10}$/.test(mobile)) return setError("Enter your 10-digit mobile number.");
    if (!/^\d{6}$/.test(pin)) return setError("Enter your 6-digit login PIN.");
    setBusy(true);
    const { data: res, error: err } = await supabase().rpc("inmate_portal_login", {
      p_mobile: mobile,
      p_pin: pin,
    });
    if (err) {
      setBusy(false);
      return setError(friendlyError(err.message));
    }
    const out = res as { ok: boolean; token?: string; error?: string } | null;
    if (!out?.ok || !out.token) {
      setBusy(false);
      return setError(out?.error || "Mobile number or PIN is wrong.");
    }
    window.localStorage.setItem(TOKEN_KEY, out.token);
    const ok = await loadData(out.token);
    setBusy(false);
    if (!ok) {
      window.localStorage.removeItem(TOKEN_KEY);
      return;
    }
    setPin("");
  }

  async function submitComplaint(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    setCError("");
    setCNotice("");
    if (cText.trim().length < 5) return setCError("Write what the problem is.");
    setCBusy(true);
    const { data: res, error: err } = await supabase().rpc("inmate_portal_raise_complaint", {
      p_token: token,
      p_category: cCategory,
      p_description: cText.trim(),
    });
    if (err) {
      setCBusy(false);
      if (/function|schema cache/i.test(err.message)) {
        return setCError("Complaint box is not switched on yet. Ask the office to run files/inmate-complaints.sql in Supabase.");
      }
      return setCError(friendlyError(err.message));
    }
    const out = res as { ok: boolean; error?: string } | null;
    if (!out?.ok) {
      setCBusy(false);
      return setCError(out?.error || "Could not save the complaint. Please try again.");
    }
    setCText("");
    setCNotice("Complaint sent to the office. You can see the status below.");
    await loadData(token, false);
    setCBusy(false);
  }

  async function signOut() {
    const t = token;
    window.localStorage.removeItem(TOKEN_KEY);
    setData(null);
    setToken(null);
    setReceipt(null);
    setNotice("You have signed out.");
    if (t) {
      try {
        await supabase().rpc("inmate_portal_logout", { p_token: t });
      } catch {
        // The local session is already cleared.
      }
    }
  }

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-brand-900 via-brand-800 to-brand-600">
        <Spinner />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-brand-900 via-brand-800 to-brand-600 p-4">
        <div className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-brand-400/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -right-24 h-72 w-72 rounded-full bg-blue-300/20 blur-3xl" />
        <div className="relative w-full max-w-sm rounded-3xl bg-white p-7 shadow-2xl ring-1 ring-white/40">
          <div className="mb-6 text-center">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500 via-brand-600 to-brand-900 text-2xl font-bold text-white shadow-lg ring-1 ring-white/30">
              SR
            </div>
            <h1 className="text-xl font-bold text-slate-900">Inmate login</h1>
            <p className="text-sm text-slate-500">Sai Rama Men&apos;s PG</p>
          </div>

          {notice && <p className="mb-4 rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-800">{notice}</p>}
          {error && (
            <div className="mb-4">
              <ErrorText>{error}</ErrorText>
            </div>
          )}

          <form onSubmit={signIn} className="space-y-4">
            <Field label="Mobile number" hint="The 10-digit number given at admission">
              <input
                className="field"
                inputMode="numeric"
                maxLength={10}
                value={mobile}
                onChange={(e) => setMobile(e.target.value.replace(/\D/g, ""))}
                autoComplete="tel"
                required
              />
            </Field>
            <Field label="6-digit login PIN" hint="Ask the office if you do not have a PIN">
              <input
                className="field tracking-[0.3em]"
                inputMode="numeric"
                maxLength={6}
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
                autoComplete="one-time-code"
                required
              />
            </Field>
            <button className="btn-primary w-full" disabled={busy}>
              {busy ? "Signing in…" : "Sign in"}
            </button>
          </form>

          <div className="mt-5 border-t border-slate-200 pt-4 text-center">
            <Link href="/" className="text-sm font-medium text-brand-700 hover:underline">
              Office / management login →
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const m = data.inmate;
  const pending = data.invoices.reduce((s, i) => s + Number(i.pending_amount || 0), 0);
  const roomLine = m.room_number
    ? `Room ${m.room_number}${m.floor !== null ? ` · ${m.floor === 0 ? "Ground floor" : `${m.floor} floor`}` : ""}`
    : "Room not set";

  if (receipt) {
    return (
      <div className="min-h-screen bg-slate-50 p-3 sm:p-6">
        <div className="mx-auto max-w-2xl space-y-4">
          <div className="no-print flex items-center justify-between gap-2">
            <button className="btn-ghost" onClick={() => setReceipt(null)}>
              Back
            </button>
            <button className="btn-primary" onClick={() => window.print()}>
              Print / Save as PDF
            </button>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-soft">
            <div className="h-1.5 bg-gradient-to-r from-brand-900 via-brand-600 to-brand-400" />
            <div className="p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4">
              <div className="flex min-w-0 items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 via-brand-600 to-brand-900 text-sm font-bold text-white">
                  SR
                </div>
                <div className="min-w-0">
                <h1 className="break-words text-lg font-bold text-brand-800 sm:text-xl">{m.hostel_name}</h1>
                {m.branch_name && <p className="text-sm font-medium text-slate-700">{m.branch_name}</p>}
                <p className="text-sm text-slate-600">{m.branch_address || m.hostel_address}</p>
                </div>
              </div>
              <div className="shrink-0 text-right">
                <p className="inline-block rounded-md bg-brand-50 px-2 py-0.5 text-sm font-semibold text-brand-800">RENT RECEIPT</p>
                <p className="text-xs text-slate-500">{receipt.receipt_no || "—"}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 py-4 text-sm">
              <div className="min-w-0">
                <p className="text-xs uppercase text-slate-500">Received from</p>
                <p className="break-words font-semibold">{m.full_name}</p>
                <p className="text-slate-600">{m.mobile}</p>
                <p className="text-slate-600">{m.code || ""}</p>
              </div>
              <div className="text-right">
                <p className="text-xs uppercase text-slate-500">Date</p>
                <p className="font-semibold">{dateLabel(receipt.paid_on)}</p>
                <p className="text-slate-600">Mode: {receipt.method.toUpperCase()}</p>
                {receipt.reference && <p className="break-words text-slate-600">Ref: {receipt.reference}</p>}
              </div>
            </div>

            <table className="w-full border-t border-slate-200 text-sm">
              <thead>
                <tr className="text-left text-xs uppercase text-slate-500">
                  <th className="py-2">Particulars</th>
                  <th className="py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-t border-slate-100">
                  <td className="py-2">
                    Room rent — {receipt.period_month ? monthLabel(receipt.period_month) : "Advance / other"}
                  </td>
                  <td className="py-2 text-right">{inr(receipt.amount)}</td>
                </tr>
                {receipt.carry_forward !== null && Number(receipt.carry_forward) > 0 && (
                  <tr className="border-t border-slate-100 text-slate-600">
                    <td className="py-2">Carry forward included</td>
                    <td className="py-2 text-right">{inr(receipt.carry_forward)}</td>
                  </tr>
                )}
                <tr className="border-t-2 border-slate-300 font-bold">
                  <td className="py-2">Total received</td>
                  <td className="py-2 text-right">{inr(receipt.amount)}</td>
                </tr>
                {receipt.balance !== null && (
                  <tr className="text-slate-600">
                    <td className="py-1 text-xs">Balance after this payment</td>
                    <td className="py-1 text-right text-xs">{inr(receipt.balance)}</td>
                  </tr>
                )}
              </tbody>
            </table>

            <div className="mt-8 flex justify-between gap-2 text-xs text-slate-500">
              <p>Received by: {receipt.received_by || "—"}</p>
              <p className="border-t border-slate-400 pt-1">Authorised signature</p>
            </div>
            <p className="mt-6 text-center text-[11px] text-slate-400">
              This is a computer generated receipt. Keep it for your records.
            </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-2 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-brand-500 to-brand-800 text-xs font-bold text-white">
              SR
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold leading-tight">{m.hostel_name}</p>
              <p className="text-xs text-slate-500">Inmate account</p>
            </div>
          </div>
          <button className="btn-ghost shrink-0 px-3 py-1.5" onClick={signOut}>
            Sign out
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-4 p-3 sm:p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h1 className="text-xl font-bold md:text-2xl">{m.full_name}</h1>
            <p className="text-sm text-slate-500">
              {m.code || "—"} · {m.mobile}
              {m.branch_name ? ` · ${m.branch_name}` : ""}
            </p>
          </div>
          <Badge tone={m.status === "active" ? "green" : "grey"}>
            {m.status === "active" ? "Active" : "Vacated"}
          </Badge>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Room" value={m.room_number ? m.room_number : "—"} hint={roomLine} />
          <Stat label="Monthly rent" value={inr(m.monthly_rent)} />
          <Stat label="Advance paid" value={inr(m.advance_paid)} />
          <Stat label="Pending rent" value={inr(pending)} tone={pending > 0 ? "bad" : "good"} />
        </div>

        <Card title="Raise a complaint">
          <p className="text-sm text-slate-600">
            Tell the office about a problem in your room or building, for example water, fan or bathroom.
          </p>
          {cNotice && <p className="mt-3 rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-800">{cNotice}</p>}
          {cError && (
            <div className="mt-3">
              <ErrorText>{cError}</ErrorText>
            </div>
          )}
          <form onSubmit={submitComplaint} className="mt-3 space-y-3">
            <Field label="What is the problem about?">
              <select className="field" value={cCategory} onChange={(e) => setCCategory(e.target.value)}>
                {Object.entries(COMPLAINT_LABEL).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Write the problem" hint="Example: Fan is not working in my room">
              <textarea
                className="field"
                rows={3}
                value={cText}
                onChange={(e) => setCText(e.target.value)}
                maxLength={1000}
                required
              />
            </Field>
            <button className="btn-primary w-full sm:w-auto" disabled={cBusy}>
              {cBusy ? "Sending…" : "Send complaint"}
            </button>
          </form>
          {(data.complaints || []).length > 0 && (
            <div className="mt-4 border-t border-slate-200 pt-3">
              <p className="text-xs uppercase tracking-wide text-slate-500">Your complaints</p>
              <ul className="mt-2 divide-y divide-slate-100">
                {(data.complaints || []).map((c) => (
                  <li key={c.id} className="py-2 text-sm">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-medium">{COMPLAINT_LABEL[c.category] || c.category}</p>
                      <Badge tone={c.status === "completed" ? "green" : c.status === "in_progress" ? "amber" : "red"}>
                        {c.status.replace("_", " ")}
                      </Badge>
                    </div>
                    <p className="text-slate-700">{c.description}</p>
                    <p className="text-xs text-slate-500">{dateLabel(c.created_at.slice(0, 10))}</p>
                    {c.resolution && <p className="text-xs text-brand-700">Office: {c.resolution}</p>}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>

        <Card title="Rent bills">
          {data.invoices.length === 0 ? (
            <Empty text="No rent bill yet." />
          ) : (
            <TableWrap>
              <thead>
                <tr>
                  <th className="th">Month</th>
                  <th className="th">Rent</th>
                  <th className="th">Carry fwd</th>
                  <th className="th">Paid</th>
                  <th className="th">Balance</th>
                  <th className="th">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.invoices.map((i) => (
                  <tr key={i.id}>
                    <td className="td">{monthLabel(i.period_month)}</td>
                    <td className="td">{inr(i.rent_amount)}</td>
                    <td className="td">{inr(i.carry_forward)}</td>
                    <td className="td">{inr(i.amount_paid)}</td>
                    <td className={"td font-semibold " + (Number(i.pending_amount) > 0 ? "text-red-600" : "text-brand-700")}>
                      {inr(i.pending_amount)}
                    </td>
                    <td className="td">
                      <Badge tone={i.status === "paid" ? "green" : i.status === "partial" ? "amber" : "red"}>
                        {i.status}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          )}
        </Card>

        <Card title="Payments and receipts">
          {data.payments.length === 0 ? (
            <Empty text="No payments recorded yet." />
          ) : (
            <TableWrap>
              <thead>
                <tr>
                  <th className="th">Receipt</th>
                  <th className="th">Date</th>
                  <th className="th">Month</th>
                  <th className="th">Amount</th>
                  <th className="th">Method</th>
                  <th className="th"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.payments.map((p) => (
                  <tr key={p.id}>
                    <td className="td">{p.receipt_no || "—"}</td>
                    <td className="td">{dateLabel(p.paid_on)}</td>
                    <td className="td">{p.period_month ? monthLabel(p.period_month) : "Advance / other"}</td>
                    <td className="td font-semibold">{inr(p.amount)}</td>
                    <td className="td uppercase">{p.method}</td>
                    <td className="td">
                      <button className="font-medium text-brand-700 hover:underline" onClick={() => setReceipt(p)}>
                        View receipt
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          )}
        </Card>

        <p className="pb-6 text-center text-xs text-slate-500">
          Joined {dateLabel(m.join_date)}. For any question about rent, contact the office.
        </p>
      </main>
    </div>
  );
}
