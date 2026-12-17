"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { uploadFile } from "@/lib/data";
import { useAuth } from "@/components/auth";
import { useBranch } from "@/components/branch";
import { Badge, Card, Empty, ErrorText, Field, Modal, Spinner } from "@/components/ui";
import { COMPLAINT_LABEL } from "@/lib/types";
import { cx, dateLabel, today } from "@/lib/format";
import type { Complaint, ComplaintStatus, Profile } from "@/lib/types";

const TABS: { key: ComplaintStatus | "all"; label: string }[] = [
  { key: "all", label: "All" },
  { key: "new", label: "New" },
  { key: "in_progress", label: "In progress" },
  { key: "completed", label: "Completed" },
];

export default function ComplaintsPage() {
  const { can } = useAuth();
  const { branchId, branch } = useBranch();
  const mayResolve = can(["owner", "manager"]);

  const [rows, setRows] = useState<Complaint[]>([]);
  const [staff, setStaff] = useState<Profile[]>([]);
  const [inmates, setInmates] = useState<{ id: string; full_name: string; room_number: string | null }[]>([]);
  const [tab, setTab] = useState<ComplaintStatus | "all">("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);

  const [category, setCategory] = useState("bathroom");
  const [description, setDescription] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [resolving, setResolving] = useState<Complaint | null>(null);
  const [assignTo, setAssignTo] = useState("");
  const [resolution, setResolution] = useState("");
  const [newStatus, setNewStatus] = useState<ComplaintStatus>("in_progress");

  const load = useCallback(async () => {
    if (!branchId) return;
    setLoading(true);
    const db = supabase();
    const [{ data, error }, { data: p }, { data: inm }, { data: rms }] = await Promise.all([
      db.from("complaints").select("*").eq("branch_id", branchId).order("created_at", { ascending: false }),
      db.from("profiles").select("id, full_name, role, phone, is_active").eq("is_active", true),
      db.from("inmates").select("id, full_name, room_id").eq("branch_id", branchId),
      db.from("rooms").select("id, room_number").eq("branch_id", branchId),
    ]);
    if (error) setError(error.message);
    setRows((data || []) as Complaint[]);
    setStaff((p || []) as Profile[]);
    const roomNo: Record<string, string> = {};
    ((rms || []) as { id: string; room_number: string }[]).forEach((r) => (roomNo[r.id] = r.room_number));
    setInmates(
      ((inm || []) as { id: string; full_name: string; room_id: string | null }[]).map((i) => ({
        id: i.id,
        full_name: i.full_name,
        room_number: i.room_id ? roomNo[i.room_id] || null : null,
      })),
    );
    setLoading(false);
  }, [branchId]);

  useEffect(() => {
    load();
  }, [load]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!description.trim()) return setError("Write what the problem is.");
    setBusy(true);
    setError("");
    const photoUrl = photo ? await uploadFile("complaints", photo, "complaint") : null;
    const { error } = await supabase().from("complaints").insert({
      branch_id: branchId,
      category,
      description,
      photo_url: photoUrl,
      status: "new",
    });
    setBusy(false);
    if (error) return setError(error.message);
    setDescription("");
    setPhoto(null);
    setOpen(false);
    load();
  }

  async function saveResolution() {
    if (!resolving) return;
    await supabase()
      .from("complaints")
      .update({
        status: newStatus,
        assigned_to: assignTo || null,
        resolution: resolution || null,
        resolved_on: newStatus === "completed" ? today() : null,
      })
      .eq("id", resolving.id);
    setResolving(null);
    setResolution("");
    setAssignTo("");
    load();
  }

  const filtered = tab === "all" ? rows : rows.filter((r) => r.status === tab);

  const tone = (s: ComplaintStatus) => (s === "new" ? "red" : s === "in_progress" ? "amber" : "green");

  function inmateLine(id: string | null | undefined) {
    if (!id) return "";
    const i = inmates.find((x) => x.id === id);
    if (!i) return "By inmate";
    return `By inmate: ${i.full_name}${i.room_number ? ` · Room ${i.room_number}` : ""}`;
  }

  if (loading) return <Spinner />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold md:text-2xl">Maintenance &amp; Complaints</h1>
          <p className="text-sm text-slate-500">
            {branch ? branch.name + " · " : ""}{rows.filter((r) => r.status !== "completed").length} open
          </p>
        </div>
        <button className="btn-primary" onClick={() => setOpen(true)}>＋ New complaint</button>
      </div>

      <ErrorText>{error}</ErrorText>

      <div className="flex gap-2 overflow-x-auto">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={cx(
              "whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium",
              tab === t.key ? "bg-brand-600 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <Empty text="No complaints here." />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {filtered.map((c) => (
            <Card key={c.id}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold">{COMPLAINT_LABEL[c.category] || c.category}</p>
                  <p className="text-xs text-slate-500">{dateLabel(c.created_at.slice(0, 10))}</p>
                  {c.inmate_id && (
                    <p className="mt-1 text-xs font-medium text-brand-700">{inmateLine(c.inmate_id)}</p>
                  )}
                </div>
                <Badge tone={tone(c.status) as any}>{c.status.replace("_", " ")}</Badge>
              </div>
              <p className="mt-2 text-sm text-slate-700">{c.description}</p>
              {c.assigned_to && (
                <p className="mt-2 text-xs text-slate-500">
                  Assigned: {staff.find((s) => s.id === c.assigned_to)?.full_name || "—"}
                </p>
              )}
              {c.resolution && <p className="mt-1 text-xs text-brand-700">Fix: {c.resolution}</p>}
              {mayResolve && c.status !== "completed" && (
                <button
                  className="btn-ghost mt-3 w-full"
                  onClick={() => {
                    setResolving(c);
                    setNewStatus(c.status === "new" ? "in_progress" : "completed");
                    setAssignTo(c.assigned_to || "");
                  }}
                >
                  Update
                </button>
              )}
            </Card>
          ))}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="New complaint">
        <form onSubmit={create} className="space-y-3">
          <Field label="Category">
            <select className="field" value={category} onChange={(e) => setCategory(e.target.value)}>
              {Object.entries(COMPLAINT_LABEL).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </Field>
          <Field label="What is the problem?" required>
            <textarea className="field" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} required />
          </Field>
          <Field label="Photo (optional)">
            <input className="field" type="file" accept="image/*" onChange={(e) => setPhoto(e.target.files?.[0] || null)} />
          </Field>
          <button className="btn-primary w-full" disabled={busy}>{busy ? "Saving…" : "Register complaint"}</button>
        </form>
      </Modal>

      <Modal open={Boolean(resolving)} onClose={() => setResolving(null)} title="Update complaint">
        <div className="space-y-3">
          <Field label="Status">
            <select className="field" value={newStatus} onChange={(e) => setNewStatus(e.target.value as ComplaintStatus)}>
              <option value="new">New</option>
              <option value="in_progress">In progress</option>
              <option value="completed">Completed</option>
            </select>
          </Field>
          <Field label="Assign to staff">
            <select className="field" value={assignTo} onChange={(e) => setAssignTo(e.target.value)}>
              <option value="">Not assigned</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>{s.full_name}</option>
              ))}
            </select>
          </Field>
          <Field label="What was done?">
            <textarea className="field" rows={2} value={resolution} onChange={(e) => setResolution(e.target.value)} />
          </Field>
          <button className="btn-primary w-full" onClick={saveResolution}>Save update</button>
        </div>
      </Modal>
    </div>
  );
}
