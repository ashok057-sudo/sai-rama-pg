"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { Empty, Spinner } from "@/components/ui";
import { dateLabel, inr, monthLabel } from "@/lib/format";

interface ReceiptData {
  receipt_no: string | null;
  amount: number;
  method: string;
  paid_on: string;
  reference: string | null;
  inmate: { full_name: string; mobile: string; code: string | null; monthly_rent: number } | null;
  invoice: { period_month: string; rent_amount: number; carry_forward: number; amount_paid: number; due_date: string } | null;
  received_by: string | null;
  balance: number;
  branch: { name: string; address: string | null } | null;
  business: { name?: string; address?: string } | null;
}

export default function ReceiptPage() {
  const params = useParams<{ id: string }>();
  const [data, setData] = useState<ReceiptData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const db = supabase();
      const { data: p } = await db.from("payments").select("*").eq("id", params.id).maybeSingle();
      if (!p) return setLoading(false);

      const [{ data: m }, { data: inv }, { data: biz }] = await Promise.all([
        db.from("inmates").select("full_name, mobile, code, monthly_rent, branch_id").eq("id", p.inmate_id).maybeSingle(),
        p.invoice_id
          ? db.from("v_invoice_balance").select("period_month, rent_amount, carry_forward, amount_paid, due_date, balance").eq("id", p.invoice_id).maybeSingle()
          : Promise.resolve({ data: null }),
        db.from("settings").select("value").eq("key", "business").maybeSingle(),
      ]);

      let receiver: string | null = null;
      if (p.received_by) {
        const { data: prof } = await db.from("profiles").select("full_name").eq("id", p.received_by).maybeSingle();
        receiver = prof?.full_name || null;
      }

      let branch: { name: string; address: string | null } | null = null;
      if ((m as any)?.branch_id) {
        const { data: br } = await db
          .from("branches")
          .select("name, address")
          .eq("id", (m as any).branch_id)
          .maybeSingle();
        branch = (br as any) || null;
      }

      setData({
        receipt_no: p.receipt_no,
        amount: Number(p.amount),
        method: p.method,
        paid_on: p.paid_on,
        reference: p.reference,
        inmate: m as any,
        invoice: inv as any,
        received_by: receiver,
        balance: Number((inv as any)?.balance || 0),
        branch,
        business: ((biz as any)?.value || null) as { name?: string; address?: string } | null,
      });
      setLoading(false);
    })();
  }, [params.id]);

  if (loading) return <Spinner />;
  if (!data) return <Empty text="Receipt not found." />;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="no-print flex items-center justify-between">
        <Link href="/payments" className="btn-ghost">Back</Link>
        <button className="btn-primary" onClick={() => window.print()}>Print / Save as PDF</button>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-soft print:shadow-none">
        <div className="h-1.5 bg-gradient-to-r from-brand-900 via-brand-600 to-brand-400" />
        <div className="p-6">
        <div className="flex items-start justify-between border-b border-slate-200 pb-4">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 via-brand-600 to-brand-900 text-sm font-bold text-white">
              SR
            </div>
            <div>
              <h1 className="break-words text-lg font-bold text-brand-800 sm:text-xl">
                {data.business?.name || "Sai Rama Men's PG Hostel"}
              </h1>
              {data.branch?.name && <p className="text-sm font-medium text-slate-700">{data.branch.name}</p>}
              <p className="text-sm text-slate-600">
                {data.branch?.address || data.business?.address || "KPHB Colony, Hyderabad, Telangana"}
              </p>
            </div>
          </div>
          <div className="text-right">
            <p className="inline-block rounded-md bg-brand-50 px-2 py-0.5 text-sm font-semibold text-brand-800">RENT RECEIPT</p>
            <p className="text-xs text-slate-500">{data.receipt_no || "—"}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 py-4 text-sm">
          <div>
            <p className="text-xs uppercase text-slate-500">Received from</p>
            <p className="font-semibold">{data.inmate?.full_name || "—"}</p>
            <p className="text-slate-600">{data.inmate?.mobile || ""}</p>
            <p className="text-slate-600">{data.inmate?.code || ""}</p>
          </div>
          <div className="text-right">
            <p className="text-xs uppercase text-slate-500">Date</p>
            <p className="font-semibold">{dateLabel(data.paid_on)}</p>
            <p className="text-slate-600">Mode: {data.method.toUpperCase()}</p>
            {data.reference && <p className="text-slate-600">Ref: {data.reference}</p>}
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
                Room rent — {data.invoice ? monthLabel(data.invoice.period_month) : "Advance / other"}
              </td>
              <td className="py-2 text-right">{inr(data.amount)}</td>
            </tr>
            {data.invoice && Number(data.invoice.carry_forward) > 0 && (
              <tr className="border-t border-slate-100 text-slate-600">
                <td className="py-2">Carry forward included</td>
                <td className="py-2 text-right">{inr(data.invoice.carry_forward)}</td>
              </tr>
            )}
            <tr className="border-t-2 border-slate-300 font-bold">
              <td className="py-2">Total received</td>
              <td className="py-2 text-right">{inr(data.amount)}</td>
            </tr>
            {data.invoice && (
              <tr className="text-slate-600">
                <td className="py-1 text-xs">Balance after this payment</td>
                <td className="py-1 text-right text-xs">{inr(data.balance)}</td>
              </tr>
            )}
          </tbody>
        </table>

        <div className="mt-8 flex justify-between text-xs text-slate-500">
          <p>Received by: {data.received_by || "—"}</p>
          <p className="border-t border-slate-400 pt-1">Authorised signature</p>
        </div>
        <p className="mt-6 text-center text-[11px] text-slate-400">
          This is a computer generated receipt. Keep it for your records.
        </p>
        </div>
      </div>
    </div>
  );
}
