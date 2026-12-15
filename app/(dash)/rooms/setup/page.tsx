"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/components/auth";
import { useBranch } from "@/components/branch";
import { Badge, Card, Empty, ErrorText, Field, Modal, Spinner } from "@/components/ui";
import { inr } from "@/lib/format";
import type { Bed, Room } from "@/lib/types";

const floorName = (f: number) => (f === 0 ? "Ground floor" : `${f} floor`);

export default function RoomSetupPage() {
  const { can } = useAuth();
  const { branchId, branch } = useBranch();
  const editable = can(["owner", "manager"]);

  const [rooms, setRooms] = useState<Room[]>([]);
  const [beds, setBeds] = useState<Bed[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);

  const [editId, setEditId] = useState<string | null>(null);
  const [number, setNumber] = useState("");
  const [floor, setFloor] = useState(0);
  const [sharing, setSharing] = useState(2);
  const [rent, setRent] = useState(9000);

  async function load() {
    if (!branchId) return;
    const db = supabase();
    const [{ data: r }, { data: b }] = await Promise.all([
      db.from("rooms").select("*").eq("branch_id", branchId).order("floor").order("room_number"),
      db.from("beds").select("*"),
    ]);
    const roomList = (r || []) as Room[];
    const ids = new Set(roomList.map((x) => x.id));
    setRooms(roomList);
    setBeds(((b || []) as Bed[]).filter((bed) => ids.has(bed.room_id)));
    setLoading(false);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [branchId]);

  const floors = Array.from(new Set(rooms.map((r) => r.floor))).sort((a, b) => a - b);

  function startAdd(floorNo = 0) {
    setEditId(null);
    setNumber("");
    setFloor(floorNo);
    setSharing(2);
    setRent(9000);
    setError("");
    setOpen(true);
  }

  function startAddFloor() {
    const next = rooms.length ? Math.max(...rooms.map((r) => r.floor)) + 1 : 0;
    startAdd(next);
  }

  async function removeFloor(f: number) {
    const list = rooms.filter((r) => r.floor === f);
    if (list.length === 0) return;
    const used = beds.filter((b) => list.some((r) => r.id === b.room_id) && b.current_inmate_id);
    if (used.length > 0) {
      return setError(`${floorName(f)} has inmates. Vacate them first.`);
    }
    const ok = window.confirm(
      `Delete ${floorName(f)} and its ${list.length} room(s)? This cannot be undone.`,
    );
    if (!ok) return;
    setError("");
    for (const r of list) {
      const { error } = await supabase().from("rooms").delete().eq("id", r.id);
      if (error) return setError(`Room ${r.room_number}: ${error.message}`);
    }
    load();
  }

  function startEdit(r: Room) {
    setEditId(r.id);
    setNumber(r.room_number);
    setFloor(r.floor);
    setSharing(r.sharing_capacity);
    setRent(r.monthly_rent);
    setError("");
    setOpen(true);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!number.trim()) return setError("Enter a room number.");
    setBusy(true);
    setError("");
    const db = supabase();

    if (editId) {
      const { error } = await db
        .from("rooms")
        .update({
          room_number: number.trim(),
          floor,
          sharing_capacity: sharing,
          monthly_rent: rent,
        })
        .eq("id", editId);
      if (error) {
        setBusy(false);
        return setError(error.message);
      }

      // Add missing beds, or remove extra free beds, to match the sharing number.
      const roomBeds = beds.filter((b) => b.room_id === editId);
      if (roomBeds.length < sharing) {
        const add = [];
        for (let i = roomBeds.length + 1; i <= sharing; i++) {
          add.push({ room_id: editId, bed_number: `B${i}` });
        }
        await db.from("beds").insert(add);
      }
      if (roomBeds.length > sharing) {
        const extra = roomBeds.slice(sharing);
        if (extra.some((b) => b.status === "occupied")) {
          setBusy(false);
          setOpen(false);
          await load();
          return setError(
            `Room ${number} has more beds in use than the new sharing number. Move those inmates first.`,
          );
        }
        await db.from("beds").delete().in(
          "id",
          extra.map((b) => b.id),
        );
      }
      setBusy(false);
      setOpen(false);
      load();
      return;
    }

    const { data: created, error } = await db
      .from("rooms")
      .insert({
        branch_id: branchId,
        room_number: number.trim(),
        floor,
        sharing_capacity: sharing,
        monthly_rent: rent,
      })
      .select("id")
      .single();

    if (error) {
      setBusy(false);
      return setError(error.message);
    }

    const newBeds = Array.from({ length: sharing }, (_, i) => ({
      room_id: created.id,
      bed_number: `B${i + 1}`,
    }));
    await db.from("beds").insert(newBeds);
    setBusy(false);
    setOpen(false);
    load();
  }

  async function toggleActive(r: Room) {
    await supabase().from("rooms").update({ is_active: !r.is_active }).eq("id", r.id);
    load();
  }

  async function removeRoom(r: Room) {
    const used = beds.filter((b) => b.room_id === r.id && b.current_inmate_id);
    if (used.length > 0) {
      setError(`Room ${r.room_number} has inmates in it. Vacate them first.`);
      return;
    }
    const ok = window.confirm(`Delete room ${r.room_number} and its beds? This cannot be undone.`);
    if (!ok) return;
    const { error } = await supabase().from("rooms").delete().eq("id", r.id);
    if (error) return setError(error.message);
    load();
  }

  if (loading) return <Spinner />;

  if (!editable) {
    return <Card title="Room setup">Only the owner and manager can change rooms.</Card>;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold md:text-2xl">Room setup</h1>
          <p className="text-sm text-slate-500">
            {branch ? branch.name + " · " : ""}{rooms.length} rooms · {beds.length} beds. Each bed is created automatically.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/rooms" className="btn-ghost">Bed board</Link>
          <button className="btn-ghost" onClick={() => startAdd()}>＋ Add room</button>
          <button className="btn-primary" onClick={startAddFloor}>＋ Add floor</button>
        </div>
      </div>

      <ErrorText>{error}</ErrorText>

      {rooms.length === 0 && <Empty text="No rooms yet. Add your first room." />}

      {floors.map((f) => {
        const list = rooms.filter((r) => r.floor === f);
        return (
          <Card
            key={f}
            title={floorName(f)}
            action={
              <button className="text-xs text-red-600 hover:underline" onClick={() => removeFloor(f)}>
                Delete floor
              </button>
            }
          >
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {list.map((r) => {
                const roomBeds = beds.filter((b) => b.room_id === r.id);
                const used = roomBeds.filter((b) => b.status === "occupied").length;
                return (
                  <div key={r.id} className="rounded-lg border border-slate-200 p-3">
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="font-semibold">Room {r.room_number}</p>
                        <p className="text-xs text-slate-500">
                          {r.sharing_capacity} sharing · {inr(r.monthly_rent)}/month
                        </p>
                      </div>
                      {r.is_active ? <Badge tone="green">Active</Badge> : <Badge tone="grey">Off</Badge>}
                    </div>
                    <p className="mt-2 text-xs text-slate-500">
                      Beds: {roomBeds.length} · In use: {used}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2 text-xs">
                      <button className="text-brand-700 hover:underline" onClick={() => startEdit(r)}>
                        Edit
                      </button>
                      <button className="text-slate-600 hover:underline" onClick={() => toggleActive(r)}>
                        {r.is_active ? "Turn off" : "Turn on"}
                      </button>
                      <button className="text-red-600 hover:underline" onClick={() => removeRoom(r)}>
                        Delete
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        );
      })}

      <Modal open={open} onClose={() => setOpen(false)} title={editId ? "Edit room" : "Add room"}>
        <form onSubmit={save} className="space-y-3">
          <Field label="Room number" required hint="For example 101, G-01 or A-12">
            <input className="field" value={number} onChange={(e) => setNumber(e.target.value)} required />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Floor" hint="0 = ground floor">
              <input
                className="field"
                type="number"
                min={0}
                value={floor}
                onChange={(e) => setFloor(Number(e.target.value || 0))}
              />
            </Field>
            <Field label="Sharing">
              <select className="field" value={sharing} onChange={(e) => setSharing(Number(e.target.value))}>
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>{n} sharing</option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="Monthly rent per bed (₹)" required>
            <input
              className="field"
              inputMode="numeric"
              value={rent}
              onChange={(e) => setRent(Number(e.target.value.replace(/\D/g, "") || 0))}
              required
            />
          </Field>
          <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
            {sharing} beds will be made: {Array.from({ length: sharing }, (_, i) => `B${i + 1}`).join(", ")}.
          </p>
          <button className="btn-primary w-full" disabled={busy}>
            {busy ? "Saving…" : editId ? "Save changes" : "Add room and beds"}
          </button>
        </form>
      </Modal>
    </div>
  );
}
