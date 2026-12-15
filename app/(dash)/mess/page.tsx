"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/components/auth";
import { useBranch } from "@/components/branch";
import { Card, ErrorText, Field, Spinner, Stat } from "@/components/ui";
import { today } from "@/lib/format";
import type { Meal } from "@/lib/types";

const MEALS: { key: Meal; label: string; time: string }[] = [
  { key: "breakfast", label: "Breakfast", time: "7:30 – 9:30 AM" },
  { key: "lunch", label: "Lunch", time: "12:30 – 2:30 PM" },
  { key: "dinner", label: "Dinner", time: "7:30 – 9:30 PM" },
];

export default function MessPage() {
  const { can } = useAuth();
  const { branchId, branch } = useBranch();
  const mayEdit = can(["owner", "manager"]);
  const [date, setDate] = useState(today());
  const [items, setItems] = useState<Record<Meal, string>>({ breakfast: "", lunch: "", dinner: "" });
  const [notes, setNotes] = useState<Record<Meal, string>>({ breakfast: "", lunch: "", dinner: "" });
  const [skips, setSkips] = useState<Record<Meal, number>>({ breakfast: 0, lunch: 0, dinner: 0 });
  const [activeInmates, setActiveInmates] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");

  async function load(d: string) {
    if (!branchId) return;
    setLoading(true);
    const db = supabase();
    const [{ data: menu }, { data: brInmates }] = await Promise.all([
      db.from("menu_plan").select("meal, items").eq("branch_id", branchId).eq("menu_date", d),
      db.from("inmates").select("id").eq("branch_id", branchId).eq("status", "active"),
    ]);

    const inmateIds = ((brInmates || []) as any[]).map((i) => i.id as string);
    const { data: sk } = inmateIds.length
      ? await db.from("meal_skips").select("meal").eq("skip_date", d).in("inmate_id", inmateIds)
      : { data: [] as any[] };
    const count = inmateIds.length;

    const m: Record<Meal, string> = { breakfast: "", lunch: "", dinner: "" };
    const n: Record<Meal, string> = { breakfast: "", lunch: "", dinner: "" };
    ((menu || []) as any[]).forEach((row) => {
      m[row.meal as Meal] = row.items;
      n[row.meal as Meal] = row.items;
    });
    setItems(m);
    setNotes(n);

    const s: Record<Meal, number> = { breakfast: 0, lunch: 0, dinner: 0 };
    ((sk || []) as any[]).forEach((row) => {
      s[row.meal as Meal] = (s[row.meal as Meal] || 0) + 1;
    });
    setSkips(s);
    setActiveInmates(count || 0);
    setLoading(false);
  }

  useEffect(() => {
    load(date);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, branchId]);

  async function save(meal: Meal) {
    if (!mayEdit) return;
    setError("");
    const { error } = await supabase()
      .from("menu_plan")
      .upsert(
        { branch_id: branchId, menu_date: date, meal, items: items[meal] },
        { onConflict: "branch_id,menu_date,meal" },
      );
    if (error) return setError(error.message);
    setSaved(`${MEALS.find((m) => m.key === meal)?.label} menu saved.`);
    setTimeout(() => setSaved(""), 2500);
  }

  if (loading) return <Spinner />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold md:text-2xl">Food &amp; Mess</h1>
          <p className="text-sm text-slate-500">
            {branch ? branch.name + " · " : ""}Daily menu, meal count and meal skips.
          </p>
        </div>
        <input className="field w-full sm:w-44" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {MEALS.map((m) => (
          <Stat
            key={m.key}
            label={`${m.label} count`}
            value={Math.max(activeInmates - (skips[m.key] || 0), 0)}
            hint={`${m.time} · ${skips[m.key] || 0} skip`}
          />
        ))}
      </div>

      <ErrorText>{error}</ErrorText>
      {saved && <p className="rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-800">{saved}</p>}

      <div className="grid gap-4 lg:grid-cols-3">
        {MEALS.map((m) => (
          <Card key={m.key} title={m.label}>
            <p className="mb-2 text-xs text-slate-500">{m.time}</p>
            <Field label="Menu">
              <textarea
                className="field"
                rows={4}
                value={items[m.key]}
                onChange={(e) => setItems((p) => ({ ...p, [m.key]: e.target.value }))}
                placeholder="e.g. Idli, sambar, chutney"
                disabled={!mayEdit}
              />
            </Field>
            {mayEdit && (
              <button className="btn-primary mt-2 w-full" onClick={() => save(m.key)}>
                Save menu
              </button>
            )}
            {notes[m.key] === "" && mayEdit && (
              <p className="mt-2 text-xs text-slate-400">No menu saved for this day yet.</p>
            )}
          </Card>
        ))}
      </div>

      <Card title="Grocery and food purchases">
        <p className="text-sm text-slate-600">
          Record grocery, vegetables and milk purchases in the Expenses page under those categories.
          They count in the food cost of the month automatically.
        </p>
        <a href="/expenses" className="btn-ghost mt-3">Go to Expenses</a>
      </Card>
    </div>
  );
}
