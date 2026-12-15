"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { uploadFile } from "@/lib/data";
import { useAuth } from "@/components/auth";
import { useBranch } from "@/components/branch";
import { Badge, Card, Empty, ErrorText, Field, Spinner, Stat } from "@/components/ui";
import { CATEGORY_LABEL } from "@/lib/types";
import { dateLabel, downloadCsv, inr, today } from "@/lib/format";
import type { Expense, PayMethod } from "@/lib/types";

const CATEGORIES = Object.keys(CATEGORY_LABEL);
type Range = "day" | "week" | "month" | "year";

function startOf(range: Range): string {
  const d = new Date();
  if (range === "week") d.setDate(d.getDate() - 6);
  if (range === "month") d.setDate(1);
  if (range === "year") {
    d.setMonth(0);
    d.setDate(1);
  }
  return d.toISOString().slice(0, 10);
}

export default function ExpensesPage() {
  const { can } = useAuth();
  const { branchId, branch } = useBranch();
  const mayEdit = can(["owner", "accountant"]);
  const [range, setRange] = useState<Range>("month");
  const [rows, setRows] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const [date, setDate] = useState(today());
  const [category, setCategory] = useState("grocery");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<PayMethod>("cash");
  const [vendor, setVendor] = useState("");
  const [bill, setBill] = useState<File | null>(null);

  const load = useCallback(async () => {
    if (!branchId) return;
    setLoading(true);
    const { data, error } = await supabase()
      .from("expenses")
      .select("*")
      .eq("branch_id", branchId)
      .gte("expense_date", startOf(range))
      .order("expense_date", { ascending: false });
    if (error) setError(error.message);
    setRows((data || []) as Expense[]);
    setLoading(false);
  }, [range, branchId]);

  useEffect(() => {
    load();
  }, [load]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const amt = Number(amount);
    if (!amt || amt <= 0) return setError("Enter a valid amount.");
    setBusy(true);
    setError("");
    const billUrl = bill ? await uploadFile("bills", bill, "bill") : null;
    const { error } = await supabase().from("expenses").insert({
      branch_id: branchId,
      expense_date: date,
      category,
      description: description || null,
      amount: amt,
      method,
      vendor_name: vendor || null,
      bill_url: billUrl,
    });
    setBusy(false);
    if (error) return setError(error.message);
    setDescription("");
    setAmount("");
    setVendor("");
    setBill(null);
    load();
  }

  const total = rows.reduce((s, r) => s + Number(r.amount), 0);
  const byCategory = rows.reduce<Record<string, number>>((acc, r) => {
    acc[r.category] = (acc[r.category] || 0) + Number(r.amount);
    return acc;
  }, {});

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold md:text-2xl">Expenses</h1>
          <p className="text-sm text-slate-500">
            {branch ? branch.name + " · " : ""}Record every rupee that leaves the hostel.
          </p>
        </div>
        <div className="flex gap-2">
          <select className="field w-28" value={range} onChange={(e) => setRange(e.target.value as Range)}>
            <option value="day">Today</option>
            <option value="week">7 days</option>
            <option value="month">This month</option>
            <option value="year">This year</option>
          </select>
          <button className="btn-ghost" onClick={() => downloadCsv(`expenses-${range}`, rows as any)}>CSV</button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Total expenses" value={inr(total)} tone="bad" />
        {Object.entries(byCategory)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 3)
          .map(([k, v]) => (
            <Stat key={k} label={CATEGORY_LABEL[k] || k} value={inr(v)} />
          ))}
      </div>

      <ErrorText>{error}</ErrorText>

      {mayEdit && (
        <Card title="Add expense">
          <form onSubmit={add} className="grid gap-3 sm:grid-cols-3">
            <Field label="Date">
              <input className="field" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
            <Field label="Category">
              <select className="field" value={category} onChange={(e) => setCategory(e.target.value)}>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>
                ))}
              </select>
            </Field>
            <Field label="Amount (₹)" required>
              <input className="field" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))} required />
            </Field>
            <Field label="Description">
              <input className="field" value={description} onChange={(e) => setDescription(e.target.value)} />
            </Field>
            <Field label="Payment method">
              <select className="field" value={method} onChange={(e) => setMethod(e.target.value as PayMethod)}>
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="bank">Bank</option>
                <option value="other">Other</option>
              </select>
            </Field>
            <Field label="Vendor name">
              <input className="field" value={vendor} onChange={(e) => setVendor(e.target.value)} />
            </Field>
            <Field label="Bill photo / PDF">
              <input className="field" type="file" accept="image/*,application/pdf" onChange={(e) => setBill(e.target.files?.[0] || null)} />
            </Field>
            <div className="flex items-end">
              <button className="btn-primary w-full" disabled={busy}>{busy ? "Saving…" : "Add expense"}</button>
            </div>
          </form>
        </Card>
      )}

      <Card title="Expense list">
        {loading ? (
          <Spinner />
        ) : rows.length === 0 ? (
          <Empty text="No expenses in this period." />
        ) : (
          <ul className="divide-y divide-slate-100">
            {rows.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 py-3">
                <div>
                  <p className="text-sm font-medium">{CATEGORY_LABEL[r.category] || r.category}</p>
                  <p className="text-xs text-slate-500">
                    {dateLabel(r.expense_date)}
                    {r.vendor_name ? ` · ${r.vendor_name}` : ""}
                    {r.description ? ` · ${r.description}` : ""}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-semibold text-red-600">-{inr(r.amount)}</p>
                  <Badge tone="slate">{r.method.toUpperCase()}</Badge>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
