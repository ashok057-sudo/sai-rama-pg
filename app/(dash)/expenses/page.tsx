"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { uploadFile } from "@/lib/data";
import { useAuth } from "@/components/auth";
import { useBranch } from "@/components/branch";
import { Badge, Card, Empty, ErrorText, Field, Modal, Spinner, Stat } from "@/components/ui";
import { CATEGORY_LABEL } from "@/lib/types";
import { dateLabel, downloadCsv, inr, today } from "@/lib/format";
import type { Expense, PayMethod } from "@/lib/types";

type Cat = { id: string; name: string; value: string };
const BUILTIN: Cat[] = Object.entries(CATEGORY_LABEL).map(([value, name]) => ({ id: "", name, value }));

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

  // Categories
  const [cats, setCats] = useState<Cat[]>(BUILTIN);
  const [manageOpen, setManageOpen] = useState(false);
  const [newCat, setNewCat] = useState("");
  const [catBusy, setCatBusy] = useState(false);
  const [catError, setCatError] = useState("");
  const [editId, setEditId] = useState("");
  const [editName, setEditName] = useState("");

  // Add expense form
  const [date, setDate] = useState(today());
  const [category, setCategory] = useState(BUILTIN[0].value);
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<PayMethod>("cash");
  const [vendor, setVendor] = useState("");
  const [bill, setBill] = useState<File | null>(null);

  const loadCats = useCallback(async () => {
    if (!branchId) return;
    const { data, error } = await supabase()
      .from("expense_categories")
      .select("id, name")
      .eq("branch_id", branchId)
      .order("name");
    if (error) {
      // Table not created yet: keep the built-in list so the page still works.
      setCats(BUILTIN);
      return;
    }
    const list: Cat[] = ((data || []) as { id: string; name: string }[]).map((c) => ({
      id: c.id,
      name: c.name,
      value: c.name,
    }));
    if (list.length > 0) setCats(list);
    else setCats([]);
  }, [branchId]);

  useEffect(() => {
    loadCats();
  }, [loadCats]);

  useEffect(() => {
    if (cats.length > 0 && !cats.some((c) => c.value === category)) setCategory(cats[0].value);
  }, [cats, category]);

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
    if (!category) return setError("Pick a category.");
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

  function catLabel(key: string): string {
    return cats.find((c) => c.value === key)?.name || CATEGORY_LABEL[key] || key;
  }

  async function addCategory() {
    const name = newCat.trim();
    setCatError("");
    if (!name) return setCatError("Type a category name.");
    if (name.length > 60) return setCatError("Keep the name under 60 letters.");
    if (!mayEdit) return;
    if (cats.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
      return setCatError("This category already exists.");
    }
    setCatBusy(true);
    const { error } = await supabase().from("expense_categories").insert({ branch_id: branchId, name });
    setCatBusy(false);
    if (error) {
      return setCatError(
        error.message.toLowerCase().includes("duplicate")
          ? "This category already exists."
          : "Could not add the category. Run expense-categories.sql in Supabase first.",
      );
    }
    setNewCat("");
    loadCats();
  }

  function startEdit(c: Cat) {
    setCatError("");
    setEditId(c.id);
    setEditName(c.name);
  }

  async function saveEdit(c: Cat) {
    const name = editName.trim();
    setCatError("");
    if (!name) return setCatError("Type a category name.");
    if (name.length > 60) return setCatError("Keep the name under 60 letters.");
    if (name.toLowerCase() !== c.name.toLowerCase() && cats.some((x) => x.name.toLowerCase() === name.toLowerCase())) {
      return setCatError("This category already exists.");
    }
    if (!mayEdit) return;
    setCatBusy(true);
    // Old expenses under the old name now show the new name too.
    if (name !== c.name) {
      const { error: e1 } = await supabase()
        .from("expenses")
        .update({ category: name })
        .eq("branch_id", branchId)
        .eq("category", c.name);
      if (e1) {
        setCatBusy(false);
        return setCatError(e1.message);
      }
    }
    const { error: e2 } = await supabase().from("expense_categories").update({ name }).eq("id", c.id);
    setCatBusy(false);
    if (e2) return setCatError(e2.message);
    setEditId("");
    setEditName("");
    loadCats();
    load();
  }

  async function removeCategory(c: Cat) {
    if (!mayEdit) return;
    setCatError("");
    if (!window.confirm(`Delete category "${c.name}"? Old expenses keep this name.`)) return;
    setCatBusy(true);
    const { error } = await supabase().from("expense_categories").delete().eq("id", c.id);
    setCatBusy(false);
    if (error) return setCatError(error.message);
    loadCats();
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
        <div className="flex flex-wrap gap-2">
          {mayEdit && (
            <button
              className="btn-ghost"
              onClick={() => {
                setCatError("");
                setEditId("");
                setManageOpen(true);
              }}
            >
              ⚙ Manage Categories
            </button>
          )}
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
            <Stat key={k} label={catLabel(k)} value={inr(v)} />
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
                {cats.map((c) => (
                  <option key={c.id || c.value} value={c.value}>{c.name}</option>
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
                  <p className="text-sm font-medium">{catLabel(r.category)}</p>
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

      <Modal open={manageOpen} onClose={() => setManageOpen(false)} title="Manage Expense Categories">
        <div className="space-y-3">
          <div className="flex gap-2">
            <input
              className="field"
              placeholder="New category name"
              value={newCat}
              maxLength={60}
              onChange={(e) => setNewCat(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addCategory();
                }
              }}
            />
            <button
              type="button"
              className="btn-primary shrink-0 px-4"
              disabled={catBusy}
              onClick={addCategory}
              aria-label="Add category"
              title="Add category"
            >
              ＋
            </button>
          </div>

          <ErrorText>{catError}</ErrorText>

          {cats.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-300 p-4 text-center text-sm text-slate-500">
              No categories yet. Type a name above and press ＋.
            </p>
          ) : (
            <ul className="max-h-[55vh] space-y-2 overflow-y-auto pr-1">
              {cats.map((c) => (
                <li
                  key={c.id || c.value}
                  className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-1.5"
                >
                  {editId && editId === c.id ? (
                    <>
                      <input
                        className="field flex-1"
                        value={editName}
                        maxLength={60}
                        autoFocus
                        onChange={(e) => setEditName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            saveEdit(c);
                          }
                          if (e.key === "Escape") setEditId("");
                        }}
                      />
                      <button
                        type="button"
                        className="btn-primary px-3 py-1 text-xs"
                        disabled={catBusy}
                        onClick={() => saveEdit(c)}
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        className="btn-ghost px-3 py-1 text-xs"
                        onClick={() => setEditId("")}
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <>
                      <span className="flex-1 break-words py-1 text-sm text-slate-800">{c.name}</span>
                      {c.id && (
                        <>
                          <button
                            type="button"
                            className="rounded-md p-1.5 text-slate-600 hover:bg-slate-200 hover:text-slate-900"
                            aria-label={`Rename ${c.name}`}
                            title="Rename"
                            onClick={() => startEdit(c)}
                          >
                            ✎
                          </button>
                          <button
                            type="button"
                            className="rounded-md p-1.5 text-rose-600 hover:bg-rose-100"
                            aria-label={`Delete ${c.name}`}
                            title="Delete"
                            onClick={() => removeCategory(c)}
                          >
                            🗑
                          </button>
                        </>
                      )}
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}

          <div className="flex justify-end pt-1">
            <button type="button" className="btn-ghost" onClick={() => setManageOpen(false)}>
              Close
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
