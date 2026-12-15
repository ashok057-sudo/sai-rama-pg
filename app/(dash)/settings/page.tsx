"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/components/auth";
import { branchLabel, useBranch } from "@/components/branch";
import { Badge, Card, ErrorText, Field, Spinner, TableWrap } from "@/components/ui";
import { ROLE_LABEL } from "@/lib/types";
import type { Branch, Profile, Role } from "@/lib/types";

interface Business {
  name: string;
  address: string;
  phone: string;
  email: string;
}
interface Meals {
  breakfast: { start: string; end: string };
  lunch: { start: string; end: string };
  dinner: { start: string; end: string };
}
interface Policy {
  advance: number;
  due_day: number;
  late_fee: number;
  notice_days: number;
}
type Rates = Record<string, number>;

export default function SettingsPage() {
  const { can, profile: me } = useAuth();
  const { branches, reload: reloadBranches, setBranchId } = useBranch();
  const isOwner = can(["owner"]);
  const canBranches = can(["owner", "manager"]);

  const [newBranch, setNewBranch] = useState("");
  const [newAddress, setNewAddress] = useState("");
  const [newParentId, setNewParentId] = useState("");
  const [allBranches, setAllBranches] = useState<Branch[]>([]);
  const [branchBusy, setBranchBusy] = useState(false);
  const [branchMsg, setBranchMsg] = useState("");

  const [business, setBusiness] = useState<Business>({ name: "", address: "", phone: "", email: "" });
  const [meals, setMeals] = useState<Meals>({
    breakfast: { start: "07:30", end: "09:30" },
    lunch: { start: "12:30", end: "14:30" },
    dinner: { start: "19:30", end: "21:30" },
  });
  const [policy, setPolicy] = useState<Policy>({ advance: 1000, due_day: 5, late_fee: 0, notice_days: 30 });
  const [rates, setRates] = useState<Rates>({ "2": 9000, "3": 8000, "4": 7000, "5": 6500 });
  const [staff, setStaff] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [busy, setBusy] = useState(false);

  async function loadBranches() {
    const db = supabase();
    const withParent = await db
      .from("branches")
      .select("id, name, address, phone, is_active, parent_id")
      .order("created_at");
    if (!withParent.error) {
      setAllBranches((withParent.data || []) as Branch[]);
      return;
    }
    // The sub-branch database update may not be run yet.
    const plain = await db.from("branches").select("id, name, address, phone, is_active").order("created_at");
    setAllBranches((plain.data || []) as Branch[]);
  }

  async function load() {
    const db = supabase();
    const [{ data: s }, { data: p }] = await Promise.all([
      db.from("settings").select("key, value"),
      db.from("profiles").select("id, full_name, phone, role, is_active").order("full_name"),
      loadBranches(),
    ]);
    ((s || []) as any[]).forEach((row) => {
      if (row.key === "business") setBusiness(row.value);
      if (row.key === "meals") setMeals(row.value);
      if (row.key === "rent_policy") setPolicy(row.value);
      if (row.key === "sharing_rates") setRates(row.value);
    });
    setStaff((p || []) as Profile[]);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  async function save() {
    setBusy(true);
    setError("");
    const db = supabase();
    const rows = [
      { key: "business", value: business },
      { key: "meals", value: meals },
      { key: "rent_policy", value: policy },
      { key: "sharing_rates", value: rates },
    ].map((r) => ({ ...r, updated_by: me?.id }));

    const { error } = await db.from("settings").upsert(rows, { onConflict: "key" });
    setBusy(false);
    if (error) return setError(error.message);
    setSaved("Settings saved.");
    setTimeout(() => setSaved(""), 2500);
  }

  async function updateStaff(id: string, patch: Partial<Profile>) {
    setError("");
    const { error } = await supabase().from("profiles").update(patch).eq("id", id);
    if (error) setError(error.message);
    load();
  }

  async function addBranch(e: React.FormEvent) {
    e.preventDefault();
    if (!newBranch.trim()) return setError("Type a branch name.");
    setBranchBusy(true);
    setError("");
    const { data, error } = await supabase()
      .from("branches")
      .insert({
        name: newBranch.trim(),
        address: newAddress.trim() || null,
        parent_id: newParentId || null,
      })
      .select("id")
      .single();
    setBranchBusy(false);
    if (error) {
      if (/parent_id|schema cache|column/i.test(error.message)) {
        return setError("Run files/subbranches-and-inmate-portal.sql in the Supabase SQL Editor first.");
      }
      return setError(error.message);
    }
    const wasSub = Boolean(newParentId);
    setNewBranch("");
    setNewAddress("");
    setNewParentId("");
    await reloadBranches();
    await loadBranches();
    if (data?.id) setBranchId(data.id);
    setBranchMsg(
      (wasSub ? "Sub-branch added." : "Branch added.") + " Now add its rooms in Rooms > Room setup.",
    );
    setTimeout(() => setBranchMsg(""), 5000);
  }

  async function renameBranch(b: Branch, patch: Partial<Branch>) {
    setError("");
    if (patch.is_active === false && allBranches.filter((x) => x.is_active).length <= 1) {
      return setError("Keep at least one branch turned on.");
    }
    const { error } = await supabase().from("branches").update(patch).eq("id", b.id);
    if (error) return setError(error.message);
    await reloadBranches();
    await loadBranches();
  }

  async function deleteBranch(b: Branch) {
    setError("");
    if (allBranches.some((x) => x.parent_id === b.id)) {
      return setError(`"${b.name}" has sub-branches. Delete its sub-branches first.`);
    }
    const ok = window.confirm(`Delete branch "${b.name}"? This cannot be undone.`);
    if (!ok) return;
    const { error } = await supabase().from("branches").delete().eq("id", b.id);
    if (error) {
      return setError(`"${b.name}" still has rooms, inmates or records. Turn it off instead.`);
    }
    await reloadBranches();
    await loadBranches();
  }

  if (loading) return <Spinner />;

  if (!canBranches) {
    return <Card title="Settings">Only the owner and manager can change settings.</Card>;
  }

  const topBranches = allBranches.filter(
    (b) => !b.parent_id || !allBranches.some((p) => p.id === b.parent_id),
  );
  const orderedBranches: { b: Branch; child: boolean }[] = [];
  topBranches.forEach((top) => {
    orderedBranches.push({ b: top, child: false });
    allBranches
      .filter((c) => c.parent_id === top.id)
      .forEach((c) => orderedBranches.push({ b: c, child: true }));
  });

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold md:text-2xl">Settings</h1>
        <p className="text-sm text-slate-500">
          {isOwner ? "Rates, timings, staff roles, branches and sub-branches." : "Branches and sub-branches."}
        </p>
      </div>

      <ErrorText>{error}</ErrorText>
      {saved && <p className="rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-800">{saved}</p>}

      {isOwner && (
      <>
      <Card title="Business details">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Hostel name">
            <input className="field" value={business.name} onChange={(e) => setBusiness({ ...business, name: e.target.value })} />
          </Field>
          <Field label="Phone">
            <input className="field" value={business.phone} onChange={(e) => setBusiness({ ...business, phone: e.target.value })} />
          </Field>
          <Field label="Address">
            <input className="field" value={business.address} onChange={(e) => setBusiness({ ...business, address: e.target.value })} />
          </Field>
          <Field label="Email">
            <input className="field" value={business.email} onChange={(e) => setBusiness({ ...business, email: e.target.value })} />
          </Field>
        </div>
      </Card>

      <Card title="Sharing rates (₹ per month)">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Object.keys(rates)
            .sort()
            .map((k) => (
              <Field key={k} label={`${k} sharing`}>
                <input
                  className="field"
                  inputMode="numeric"
                  value={rates[k]}
                  onChange={(e) => setRates({ ...rates, [k]: Number(e.target.value.replace(/\D/g, "") || 0) })}
                />
              </Field>
            ))}
        </div>
      </Card>

      <Card title="Meal timings">
        <div className="grid gap-3 sm:grid-cols-3">
          {(["breakfast", "lunch", "dinner"] as const).map((m) => (
            <div key={m} className="space-y-2">
              <p className="text-sm font-medium capitalize">{m}</p>
              <input
                className="field"
                type="time"
                value={meals[m].start}
                onChange={(e) => setMeals({ ...meals, [m]: { ...meals[m], start: e.target.value } })}
              />
              <input
                className="field"
                type="time"
                value={meals[m].end}
                onChange={(e) => setMeals({ ...meals, [m]: { ...meals[m], end: e.target.value } })}
              />
            </div>
          ))}
        </div>
      </Card>

      <Card title="Rent policy">
        <div className="grid gap-3 sm:grid-cols-4">
          <Field label="Advance (₹)">
            <input className="field" inputMode="numeric" value={policy.advance} onChange={(e) => setPolicy({ ...policy, advance: Number(e.target.value.replace(/\D/g, "") || 0) })} />
          </Field>
          <Field label="Default due day">
            <input className="field" type="number" min={1} max={28} value={policy.due_day} onChange={(e) => setPolicy({ ...policy, due_day: Number(e.target.value) })} />
          </Field>
          <Field label="Late fee (₹)">
            <input className="field" inputMode="numeric" value={policy.late_fee} onChange={(e) => setPolicy({ ...policy, late_fee: Number(e.target.value.replace(/\D/g, "") || 0) })} />
          </Field>
          <Field label="Notice days">
            <input className="field" type="number" value={policy.notice_days} onChange={(e) => setPolicy({ ...policy, notice_days: Number(e.target.value) })} />
          </Field>
        </div>
        <button className="btn-primary mt-4" onClick={save} disabled={busy}>
          {busy ? "Saving…" : "Save settings"}
        </button>
      </Card>
      </>
      )}

      <Card title="Branches and sub-branches">
        <p className="mb-3 text-sm text-slate-600">
          One branch is one building. Each branch has its own rooms, inmates, rent and expenses.
          A sub-branch is a smaller branch under a main branch. Switch branch from the menu.
        </p>

        <div className="space-y-2">
          {orderedBranches.map(({ b, child }) => (
            <div
              key={b.id}
              className={
                "flex flex-col gap-2 rounded-lg border p-3 " +
                (child ? "ml-3 border-brand-200 bg-brand-50/40 sm:ml-6" : "border-slate-200")
              }
            >
              <div className="flex flex-wrap items-center gap-2">
                {child && <Badge tone="green">Sub-branch</Badge>}
                {!b.is_active && <Badge tone="grey">Off</Badge>}
                <span className="text-xs text-slate-500">
                  {child ? `Under ${branchLabel(b, allBranches).split(" › ")[0]}` : "Main branch"}
                </span>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <input
                  className="field flex-1"
                  defaultValue={b.name}
                  onBlur={(e) => {
                    const v = e.target.value.trim();
                    if (v && v !== b.name) renameBranch(b, { name: v });
                  }}
                />
                <input
                  className="field flex-1"
                  placeholder="Address"
                  defaultValue={b.address || ""}
                  onBlur={(e) => {
                    const v = e.target.value.trim();
                    if (v !== (b.address || "")) renameBranch(b, { address: v || null });
                  }}
                />
                <div className="flex gap-2">
                  <button
                    className="btn-ghost"
                    onClick={() => renameBranch(b, { is_active: !b.is_active })}
                  >
                    {b.is_active ? "Turn off" : "Turn on"}
                  </button>
                  <button className="btn-ghost text-red-600" onClick={() => deleteBranch(b)}>
                    Delete
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        <form onSubmit={addBranch} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="New branch name" required>
            <input className="field" value={newBranch} onChange={(e) => setNewBranch(e.target.value)} placeholder="e.g. Miyapur Branch" />
          </Field>
          <Field label="Address">
            <input className="field" value={newAddress} onChange={(e) => setNewAddress(e.target.value)} />
          </Field>
          <Field label="Under branch" hint="Leave empty for a main branch">
            <select className="field" value={newParentId} onChange={(e) => setNewParentId(e.target.value)}>
              <option value="">Main branch (no parent)</option>
              {allBranches
                .filter((b) => b.is_active)
                .map((b) => (
                  <option key={b.id} value={b.id}>{branchLabel(b, allBranches)}</option>
                ))}
            </select>
          </Field>
          <div className="flex items-end">
            <button className="btn-primary w-full" disabled={branchBusy}>
              {branchBusy ? "Saving…" : newParentId ? "Add sub-branch" : "Add branch"}
            </button>
          </div>
        </form>
        {branchMsg && <p className="mt-2 text-sm text-brand-700">{branchMsg}</p>}
        <p className="mt-3 text-xs text-slate-500">
          After you add a branch, choose it in the menu. Open Rooms → Room setup and add its floors and rooms. Then add the inmates.
        </p>
      </Card>

      {isOwner && (
      <Card title="Staff accounts">
        <TableWrap>
          <thead>
            <tr>
              <th className="th">Name</th>
              <th className="th">Role</th>
              <th className="th">Active</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {staff.map((s) => (
              <tr key={s.id}>
                <td className="td">
                  {s.full_name}
                  {s.id === me?.id && <span className="ml-2"><Badge tone="green">you</Badge></span>}
                </td>
                <td className="td">
                  <select
                    className="field py-1"
                    value={s.role}
                    onChange={(e) => updateStaff(s.id, { role: e.target.value as Role })}
                  >
                    {Object.entries(ROLE_LABEL).map(([k, v]) => (
                      <option key={k} value={k}>{v}</option>
                    ))}
                  </select>
                </td>
                <td className="td">
                  <input
                    type="checkbox"
                    checked={s.is_active}
                    onChange={(e) => updateStaff(s.id, { is_active: e.target.checked })}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
        <p className="mt-3 text-xs text-slate-500">
          To add a staff member: create the login in Supabase → Authentication → Users, then set the
          role here.
        </p>
      </Card>
      )}
    </div>
  );
}
