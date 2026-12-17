"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { ensureInvoices, loadInvoices, nextReceiptNo } from "@/lib/data";
import { useAuth } from "@/components/auth";
import { useBranch } from "@/components/branch";
import { Badge, Card, Empty, ErrorText, Field, Modal, Spinner, Stat, TableWrap } from "@/components/ui";
import { dateLabel, inr, monthLabel, monthOptions, today, waLink } from "@/lib/format";
import type { InvoiceBalance, PayMethod } from "@/lib/types";

export default function PaymentsPage() {
  const { can, profile } = useAuth();
  const { branchId, branch } = useBranch();
  const mayCollect = can(["owner", "accountant"]) || (can(["manager"]) && true);

  const [month, setMonth] = useState(monthOptions(1)[0].value);
  const [rows, setRows] = useState<InvoiceBalance[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [target, setTarget] = useState<InvoiceBalance | null>(null);

  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<PayMethod>("cash");
  const [paidOn, setPaidOn] = useState(today());
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);
  const [savedReceipt, setSavedReceipt] = useState<{ no: string; paymentId: string | null } | null>(null);

  const load = useCallback(async () => {
    if (!branchId) return;
    setLoading(true);
    await ensureInvoices(month, branchId);
    setRows(await loadInvoices(month, branchId));
    setLoading(false);
  }, [month, branchId]);

  useEffect(() => {
    load();
  }, [load]);

  function openCollect(r: InvoiceBalance) {
    setTarget(r);
    setAmount(String(Math.round(r.pending_amount)));
    setMethod("cash");
    setPaidOn(today());
    setReference("");
    setSavedReceipt(null);
    setError("");
  }

  async function collect(e: React.FormEvent) {
    e.preventDefault();
    if (!target) return;
    const amt = Number(amount);
    if (!amt || amt <= 0) return setError("Enter a valid amount.");
    setBusy(true);
    setError("");

    const receipt = await nextReceiptNo();
    const { data: saved, error } = await supabase()
      .from("payments")
      .insert({
        invoice_id: target.id,
        inmate_id: target.inmate_id,
        amount: amt,
        method,
        paid_on: paidOn,
        reference: reference || null,
        receipt_no: receipt,
        received_by: profile?.id,
      })
      .select("id")
      .single();

    setBusy(false);
    if (error) return setError(error.message);
    setSavedReceipt({ no: receipt, paymentId: saved?.id || null });
    await load();
  }

  function reminderMessage(r: InvoiceBalance) {
    const hostel = branch?.name || "Sai Rama Men's PG";
    return (
      `Hello ${r.full_name}, this is a rent reminder from ${hostel}. ` +
      `Your rent balance of ${inr(r.pending_amount)} for ${monthLabel(r.period_month)} is due on ${dateLabel(r.due_date)}. ` +
      `Kindly pay at the office. Thank you.`
    );
  }

  const billed = rows.reduce((s, r) => s + Number(r.rent_amount) + Number(r.carry_forward), 0);
  const collected = rows.reduce((s, r) => s + Number(r.amount_paid), 0);
  const pending = rows.reduce((s, r) => s + Number(r.pending_amount), 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold md:text-2xl">Rent &amp; Payments</h1>
          <p className="text-sm text-slate-500">
            {branch ? branch.name + " · " : ""}Bills are created automatically for active inmates.
          </p>
        </div>
        <select className="field w-full sm:w-48" value={month} onChange={(e) => setMonth(e.target.value)}>
          {monthOptions(18).map((m) => (
            <option key={m.value} value={m.value}>{m.label}</option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Stat label="Billed" value={inr(billed)} />
        <Stat label="Collected" value={inr(collected)} tone="good" />
        <Stat label="Pending" value={inr(pending)} tone="bad" />
      </div>

      <Card title={monthLabel(month)}>
        {loading ? (
          <Spinner />
        ) : rows.length === 0 ? (
          <Empty text="No bills for this month. Add inmates first." />
        ) : (
          <TableWrap>
            <thead>
              <tr>
                <th className="th">Inmate</th>
                <th className="th">Room</th>
                <th className="th">Rent</th>
                <th className="th">Carry</th>
                <th className="th">Paid</th>
                <th className="th">Balance</th>
                <th className="th">Due</th>
                <th className="th">Status</th>
                <th className="th"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="td">
                    <Link href={`/inmates/${r.inmate_id}`} className="font-medium text-brand-700 hover:underline">
                      {r.full_name}
                    </Link>
                    <div className="text-xs text-slate-500">{r.mobile}</div>
                  </td>
                  <td className="td">{r.room_number || "—"}</td>
                  <td className="td">{inr(r.rent_amount)}</td>
                  <td className="td">{inr(r.carry_forward)}</td>
                  <td className="td">{inr(r.amount_paid)}</td>
                  <td className={"td font-semibold " + (r.pending_amount > 0 ? "text-red-600" : "text-brand-700")}>
                    {inr(r.pending_amount)}
                  </td>
                  <td className="td">
                    <span className={r.is_overdue ? "font-semibold text-red-600" : ""}>{dateLabel(r.due_date)}</span>
                  </td>
                  <td className="td">
                    <Badge tone={r.status === "paid" ? "green" : r.status === "partial" ? "amber" : "red"}>
                      {r.status}
                    </Badge>
                  </td>
                  <td className="td">
                    <div className="flex flex-wrap gap-2">
                      {r.pending_amount > 0 && mayCollect && (
                        <button className="btn-primary px-3 py-1" onClick={() => openCollect(r)}>Collect</button>
                      )}
                      {r.pending_amount > 0 && (
                        <a
                          className="btn-ghost px-3 py-1"
                          href={waLink(r.mobile, reminderMessage(r))}
                          target="_blank"
                          rel="noreferrer"
                          title="Open WhatsApp with a ready rent reminder message"
                        >
                          Remind
                        </a>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </Card>

      <Modal open={Boolean(target)} onClose={() => setTarget(null)} title="Collect rent">
        {target && (
          <form onSubmit={collect} className="space-y-3">
            <div className="rounded-lg bg-slate-50 p-3 text-sm">
              <p className="font-semibold">{target.full_name}</p>
              <p className="text-slate-600">
                {monthLabel(target.period_month)} · Balance {inr(target.pending_amount)}
              </p>
            </div>

            <Field label="Amount received (₹)" required>
              <input className="field" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))} required />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Payment method">
                <select className="field" value={method} onChange={(e) => setMethod(e.target.value as PayMethod)}>
                  <option value="cash">Cash</option>
                  <option value="upi">UPI</option>
                  <option value="bank">Bank transfer</option>
                  <option value="other">Other</option>
                </select>
              </Field>
              <Field label="Payment date">
                <input className="field" type="date" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
              </Field>
            </div>
            <Field label="Reference (UPI ID / cheque no.)">
              <input className="field" value={reference} onChange={(e) => setReference(e.target.value)} />
            </Field>

            <ErrorText>{error}</ErrorText>

            {savedReceipt ? (
              <div className="space-y-2">
                <p className="rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-800">
                  Payment saved. Receipt {savedReceipt.no}.
                </p>
                {savedReceipt.paymentId && (
                  <Link
                    href={`/payments/receipt/${savedReceipt.paymentId}`}
                    onClick={() => setTarget(null)}
                    className="btn-primary w-full"
                  >
                    Open fee receipt
                  </Link>
                )}
                <button className="btn-ghost w-full" onClick={() => setTarget(null)}>
                  Done
                </button>
              </div>
            ) : (
              <button className="btn-primary w-full" disabled={busy}>
                {busy ? "Saving…" : `Save payment of ${inr(Number(amount || 0))}`}
              </button>
            )}
          </form>
        )}
      </Modal>
    </div>
  );
}
