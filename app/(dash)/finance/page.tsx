"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { loadFinance } from "@/lib/data";
import { useAuth } from "@/components/auth";
import { useBranch } from "@/components/branch";
import { Card, ErrorText, Field, Spinner, Stat, TableWrap } from "@/components/ui";
import { downloadCsv, inr, monthLabel, monthOptions, today } from "@/lib/format";
import type { MonthFinance } from "@/lib/types";

export default function FinancePage() {
  const { can } = useAuth();
  const { branchId, branch } = useBranch();
  const mayAdd = can(["owner", "accountant"]);

  const [rows, setRows] = useState<MonthFinance[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const [date, setDate] = useState(today());
  const [source, setSource] = useState("misc");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");

  async function load() {
    if (!branchId) return;
    setLoading(true);
    setRows(await loadFinance(12, branchId));
    setLoading(false);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [branchId]);

  async function addIncome(e: React.FormEvent) {
    e.preventDefault();
    const amt = Number(amount);
    if (!amt) return setError("Enter a valid amount.");
    setBusy(true);
    setError("");
    const { error } = await supabase().from("other_income").insert({
      branch_id: branchId,
      income_date: date,
      source,
      amount: amt,
      description: note || null,
    });
    setBusy(false);
    if (error) return setError(error.message);
    setAmount("");
    setNote("");
    load();
  }

  if (loading) return <Spinner />;

  const now = rows[0] || {
    month: today(),
    rent_collected: 0,
    other_income: 0,
    total_income: 0,
    total_expenses: 0,
    pending_rent: 0,
  };
  const profit = now.total_income - now.total_expenses;
  const year = rows.slice(0, 12);
  const yearIncome = year.reduce((s, r) => s + r.total_income, 0);
  const yearExpense = year.reduce((s, r) => s + r.total_expenses, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold md:text-2xl">Income &amp; Profit</h1>
          <p className="text-sm text-slate-500">
            {branch ? branch.name + " · " : ""}Only money actually received counts as income. Pending rent is shown separately.
          </p>
        </div>
        <button className="btn-ghost" onClick={() => downloadCsv("monthly-finance", rows as any)}>Export CSV</button>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label={`Rent collected · ${monthLabel(now.month)}`} value={inr(now.rent_collected)} tone="good" />
        <Stat label="Other income" value={inr(now.other_income)} />
        <Stat label="Expenses" value={inr(now.total_expenses)} tone="bad" />
        <Stat label="Profit" value={inr(profit)} tone={profit >= 0 ? "good" : "bad"} />
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Pending rent (not income)" value={inr(now.pending_rent)} tone="warn" />
        <Stat label="Total received (month)" value={inr(now.total_income)} />
        <Stat label="12-month income" value={inr(yearIncome)} />
        <Stat label="12-month profit" value={inr(yearIncome - yearExpense)} tone={yearIncome - yearExpense >= 0 ? "good" : "bad"} />
      </div>

      <ErrorText>{error}</ErrorText>

      {mayAdd && (
        <Card title="Add other income">
          <form onSubmit={addIncome} className="grid gap-3 sm:grid-cols-4">
            <Field label="Date">
              <input className="field" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
            <Field label="Source">
              <select className="field" value={source} onChange={(e) => setSource(e.target.value)}>
                <option value="late_fee">Late fee</option>
                <option value="guest_stay">Guest stay</option>
                <option value="misc">Miscellaneous</option>
                <option value="other">Other</option>
              </select>
            </Field>
            <Field label="Amount (₹)">
              <input className="field" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))} />
            </Field>
            <Field label="Note">
              <input className="field" value={note} onChange={(e) => setNote(e.target.value)} />
            </Field>
            <div className="sm:col-span-4">
              <button className="btn-primary" disabled={busy}>{busy ? "Saving…" : "Add income"}</button>
            </div>
          </form>
        </Card>
      )}

      <Card title="Month by month">
        <TableWrap>
          <thead>
            <tr>
              <th className="th">Month</th>
              <th className="th">Rent collected</th>
              <th className="th">Other income</th>
              <th className="th">Total received</th>
              <th className="th">Expenses</th>
              <th className="th">Profit</th>
              <th className="th">Pending rent</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r) => {
              const p = r.total_income - r.total_expenses;
              return (
                <tr key={r.month}>
                  <td className="td">{monthLabel(r.month)}</td>
                  <td className="td">{inr(r.rent_collected)}</td>
                  <td className="td">{inr(r.other_income)}</td>
                  <td className="td">{inr(r.total_income)}</td>
                  <td className="td text-red-600">{inr(r.total_expenses)}</td>
                  <td className={"td font-semibold " + (p >= 0 ? "text-brand-700" : "text-red-600")}>{inr(p)}</td>
                  <td className="td text-amber-600">{inr(r.pending_rent)}</td>
                </tr>
              );
            })}
          </tbody>
        </TableWrap>
        <p className="mt-2 text-xs text-slate-500">
          Months list: {monthOptions(1)[0].label} and the previous 11 months.
        </p>
      </Card>
    </div>
  );
}
