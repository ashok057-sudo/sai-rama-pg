"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/components/auth";
import { useBranch } from "@/components/branch";
import { Badge, ErrorText, Field, Modal, Spinner } from "@/components/ui";
import { cx, inr } from "@/lib/format";
import type { Bed, BedStatus, Inmate, Room } from "@/lib/types";

const ordinal = (n: number) => {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};
const floorLabel = (f: number) => (f === 0 ? "Ground Floor" : `${ordinal(f)} Floor`);

function Icon({ d, className = "h-4 w-4" }: { d: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <path d={d} />
    </svg>
  );
}
const D_PLUS = "M12 5v14M5 12h14";
const D_MINUS = "M5 12h14";
const D_TRASH = "M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6";
const D_USER_PLUS = "M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M8.5 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M20 8v6M23 11h-6";
const D_BED = "M2 4v16M2 8h18a2 2 0 0 1 2 2v10M2 17h20M6 8v9";
const D_USER = "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8";
const D_WRENCH = "M14.7 6.3a4 4 0 0 0-5.6 5.6L3 18l3 3 6.1-6.1a4 4 0 0 0 5.6-5.6l-2.9 2.9-2.1-2.1 2.9-2.9z";

export default function RoomsPage() {
  const { can } = useAuth();
  const { branchId, branch } = useBranch();
  const editable = can(["owner", "manager"]);

  const [floor, setFloor] = useState(0);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [beds, setBeds] = useState<Bed[]>([]);
  const [inmates, setInmates] = useState<Inmate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<Bed | null>(null);

  const [addOpen, setAddOpen] = useState(false);
  const [addFloorNo, setAddFloorNo] = useState<number>(0);
  const [newNumber, setNewNumber] = useState("");
  const [newSharing, setNewSharing] = useState(4);
  const [newRent, setNewRent] = useState(9000);
  const [busy, setBusy] = useState(false);
  const [removeOpen, setRemoveOpen] = useState(false);

  async function load() {
    if (!branchId) return;
    const db = supabase();
    const [{ data: r }, { data: b }, { data: i }, { error: e }] = await Promise.all([
      db.from("rooms").select("*").eq("branch_id", branchId).eq("is_active", true).order("room_number"),
      db.from("beds").select("*").order("bed_number"),
      db.from("inmates").select("*").eq("branch_id", branchId).eq("status", "active"),
      db.from("rooms").select("id").eq("branch_id", branchId).limit(1),
    ]);
    if (e) setError(e.message);
    const roomList = (r || []) as Room[];
    const roomIds = new Set(roomList.map((x) => x.id));
    setRooms(roomList);
    setBeds(((b || []) as Bed[]).filter((bed) => roomIds.has(bed.room_id)));
    setInmates((i || []) as Inmate[]);
    setLoading(false);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [branchId]);

  useEffect(() => {
    const channel = supabase()
      .channel("beds-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "beds" }, () => load())
      .on("postgres_changes", { event: "*", schema: "public", table: "inmates" }, () => load())
      .on("postgres_changes", { event: "*", schema: "public", table: "rooms" }, () => load())
      .subscribe();
    return () => {
      supabase().removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [branchId]);

  function roomStats(room: Room) {
    const list = beds
      .filter((b) => b.room_id === room.id)
      .sort((a, b) => a.bed_number.localeCompare(b.bed_number, undefined, { numeric: true }));
    const occupied = list.filter((b) => b.status === "occupied").length;
    const vacant = list.filter((b) => b.status === "available").length;
    return { list, occupied, vacant, total: list.length };
  }

  const floors = useMemo(
    () => Array.from(new Set(rooms.map((r) => r.floor))).sort((a, b) => a - b),
    [rooms],
  );
  const floorRooms = useMemo(() => rooms.filter((r) => r.floor === floor), [rooms, floor]);

  useEffect(() => {
    if (floors.length > 0 && !floors.includes(floor)) setFloor(floors[0]);
  }, [floors, floor]);

  const inmateOf = (bedId: string) => inmates.find((i) => i.bed_id === bedId);
  const selectedInmate = selected ? inmateOf(selected.id) : undefined;

  const floorVacant = (f: number) =>
    rooms.filter((r) => r.floor === f).reduce((sum, r) => sum + roomStats(r).vacant, 0);

  function openAddRoom(floorNo: number) {
    setError("");
    setNewNumber("");
    setNewSharing(4);
    setNewRent(9000);
    setAddFloorNo(floorNo);
    setAddOpen(true);
  }

  function addFloor() {
    const next = rooms.length ? Math.max(...rooms.map((r) => r.floor)) + 1 : 0;
    openAddRoom(next);
  }

  async function saveRoom(e: React.FormEvent) {
    e.preventDefault();
    if (!newNumber.trim()) return setError("Enter a room number.");
    setBusy(true);
    setError("");
    const db = supabase();
    const { data: created, error: e1 } = await db
      .from("rooms")
      .insert({
        branch_id: branchId,
        room_number: newNumber.trim(),
        floor: addFloorNo,
        sharing_capacity: newSharing,
        monthly_rent: newRent,
        is_active: true,
      })
      .select("id")
      .single();
    if (e1) {
      setBusy(false);
      return setError(e1.message);
    }
    const newBeds = Array.from({ length: newSharing }, (_, i) => ({
      room_id: created.id,
      bed_number: `B${i + 1}`,
    }));
    const { error: e2 } = await db.from("beds").insert(newBeds);
    setBusy(false);
    if (e2) return setError(e2.message);
    setFloor(addFloorNo);
    setAddOpen(false);
    load();
  }

  async function changeSharing(room: Room, delta: number) {
    if (!editable) return;
    setError("");
    const { list, total, occupied } = roomStats(room);
    const next = total + delta;
    if (next < 1) return;
    if (delta > 0) {
      const maxN = list.reduce((m, b) => Math.max(m, parseInt(b.bed_number.replace(/\D/g, "")) || 0), 0);
      const { error: e1 } = await supabase().from("beds").insert({ room_id: room.id, bed_number: `B${maxN + 1}` });
      if (e1) return setError(e1.message);
      const { error: e2 } = await supabase().from("rooms").update({ sharing_capacity: next }).eq("id", room.id);
      if (e2) return setError(e2.message);
      load();
      return;
    }
    if (occupied >= next) {
      return setError(`Room ${room.room_number}: ${occupied} bed(s) are in use. Move those inmates first.`);
    }
    const last = list[list.length - 1];
    if (!last) return;
    const { error: e1 } = await supabase().from("beds").delete().eq("id", last.id);
    if (e1) return setError(e1.message);
    const { error: e2 } = await supabase().from("rooms").update({ sharing_capacity: next }).eq("id", room.id);
    if (e2) return setError(e2.message);
    load();
  }

  async function removeRoom(room: Room) {
    const { occupied } = roomStats(room);
    if (occupied > 0) {
      setError(`Room ${room.room_number} has inmates. Vacate them first.`);
      return;
    }
    if (!window.confirm(`Delete room ${room.room_number} and its beds? This cannot be undone.`)) return;
    setError("");
    const { error: e1 } = await supabase().from("rooms").delete().eq("id", room.id);
    if (e1) return setError(e1.message);
    load();
  }

  async function removeFloor() {
    const list = floorRooms;
    if (list.length === 0) return;
    const used = list.some((r) => roomStats(r).occupied > 0);
    if (used) {
      setError(`${floorLabel(floor)} has inmates. Vacate them first.`);
      return;
    }
    if (!window.confirm(`Delete ${floorLabel(floor)} and its ${list.length} room(s)? This cannot be undone.`)) return;
    setError("");
    for (const r of list) {
      const { error: e1 } = await supabase().from("rooms").delete().eq("id", r.id);
      if (e1) return setError(`Room ${r.room_number}: ${e1.message}`);
    }
    load();
  }

  async function setBedStatus(status: BedStatus) {
    if (!selected || !editable) return;
    await supabase().from("beds").update({ status }).eq("id", selected.id);
    setSelected(null);
    load();
  }

  if (loading) return <Spinner />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold md:text-2xl">Select Floor</h1>
          {branch && <p className="text-sm text-slate-500">{branch.name}</p>}
        </div>
        {editable && (
          <div className="flex flex-wrap gap-2">
            <button className="btn-ghost" onClick={addFloor}>
              <Icon d={D_PLUS} /> Add Floor
            </button>
            <button
              className="btn-ghost text-rose-600 hover:border-rose-300 hover:bg-rose-50"
              onClick={removeFloor}
              disabled={floorRooms.length === 0}
            >
              <Icon d={D_TRASH} /> Remove Floor
            </button>
          </div>
        )}
      </div>

      <ErrorText>{error}</ErrorText>

      {floors.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
          No rooms yet. Press Add Floor to start.
        </div>
      )}

      {floors.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {floors.map((f) => {
            const active = f === floor;
            const vacant = floorVacant(f);
            return (
              <button
                key={f}
                onClick={() => setFloor(f)}
                className={cx(
                  "min-w-[108px] rounded-xl border px-4 py-2 text-left transition",
                  active
                    ? "border-orange-500 bg-gradient-to-b from-orange-400 to-orange-500 text-white shadow-md"
                    : "border-slate-200 bg-white text-slate-800 hover:border-orange-300",
                )}
              >
                <span className="block text-sm font-semibold">{floorLabel(f)}</span>
                <span className={cx("block text-xs", active ? "text-white/90" : "text-slate-500")}>
                  {vacant} vacant
                </span>
              </button>
            );
          })}
        </div>
      )}

      {floors.length > 0 && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold md:text-xl">{floorLabel(floor)} - Rooms</h2>
            <div className="flex flex-wrap items-center gap-2">
              <span className="mr-1 text-sm text-slate-500">
                {floorRooms.length} room{floorRooms.length === 1 ? "" : "s"}
              </span>
              {editable && (
                <>
                  <button className="btn-ghost" onClick={() => openAddRoom(floor)}>
                    <Icon d={D_PLUS} /> Add Room
                  </button>
                  <button
                    className="btn-ghost text-rose-600 hover:border-rose-300 hover:bg-rose-50"
                    onClick={() => {
                      setError("");
                      setRemoveOpen(true);
                    }}
                    disabled={floorRooms.length === 0}
                  >
                    <Icon d={D_TRASH} /> Remove Room
                  </button>
                </>
              )}
              <Link href="/rooms/setup" className="text-xs text-slate-500 hover:underline">
                Room setup
              </Link>
            </div>
          </div>

          {floorRooms.length === 0 && (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
              No rooms on this floor. Press Add Room.
            </div>
          )}

          <div
            className={cx(
              "grid gap-4 sm:grid-cols-2",
              floor === 1 ? "lg:grid-cols-3" : "lg:grid-cols-4",
            )}
          >
            {floorRooms.map((room) => {
              const { list, occupied, vacant, total } = roomStats(room);
              const tone = occupied === 0 ? "empty" : vacant === 0 ? "full" : "partial";
              return (
                <div
                  key={room.id}
                  className={cx(
                    "flex flex-col rounded-2xl border-2 p-4 shadow-soft transition",
                    tone === "empty" && "border-emerald-300/80 bg-emerald-50",
                    tone === "partial" && "border-orange-300/80 bg-orange-50",
                    tone === "full" && "border-rose-300/80 bg-rose-50",
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-lg font-bold text-slate-900">Room {room.room_number}</p>
                    <span
                      className={cx(
                        "rounded-full px-2.5 py-0.5 text-xs font-semibold text-white",
                        tone === "empty" && "bg-emerald-500",
                        tone === "partial" && "bg-orange-500",
                        tone === "full" && "bg-rose-500",
                      )}
                    >
                      {tone === "empty" ? "Empty" : tone === "partial" ? `${vacant} Vacant` : "Full"}
                    </span>
                  </div>

                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-sm text-slate-600">
                      <Icon d={D_USER} /> {total} Sharing
                    </span>
                    {editable && (
                      <span className="flex items-center gap-1">
                        <button
                          type="button"
                          aria-label={`Remove one bed from room ${room.room_number}`}
                          onClick={() => changeSharing(room, -1)}
                          className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white/70 text-slate-600 hover:border-slate-300 hover:bg-white"
                        >
                          <Icon d={D_MINUS} className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Add one bed to room ${room.room_number}`}
                          onClick={() => changeSharing(room, 1)}
                          className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white/70 text-slate-600 hover:border-slate-300 hover:bg-white"
                        >
                          <Icon d={D_PLUS} className="h-3.5 w-3.5" />
                        </button>
                      </span>
                    )}
                  </div>

                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {list.map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        title={
                          b.status === "occupied"
                            ? `Bed ${b.bed_number} · Occupied`
                            : b.status === "available"
                              ? `Bed ${b.bed_number} · Empty`
                              : b.status === "reserved"
                                ? `Bed ${b.bed_number} · Reserved`
                                : `Bed ${b.bed_number} · Maintenance`
                        }
                        onClick={() => setSelected(b)}
                        className={cx(
                          "flex h-9 w-9 items-center justify-center rounded-lg border transition active:scale-95",
                          b.status === "occupied" && "border-slate-800 bg-slate-800 text-white",
                          b.status === "available" &&
                            "border-slate-200 bg-white/80 text-slate-500 hover:border-emerald-400 hover:text-emerald-600",
                          b.status === "reserved" && "border-amber-300 bg-amber-100 text-amber-700",
                          b.status === "maintenance" && "border-slate-300 bg-slate-100 text-slate-500",
                        )}
                      >
                        {b.status === "occupied" ? (
                          <Icon d={D_BED} />
                        ) : b.status === "available" ? (
                          <Icon d={D_USER_PLUS} />
                        ) : b.status === "reserved" ? (
                          <Icon d={D_USER} />
                        ) : (
                          <Icon d={D_WRENCH} />
                        )}
                      </button>
                    ))}
                  </div>

                  <div className="mt-4 border-t border-black/5 pt-3 text-xs font-medium text-slate-600">
                    {occupied}/{total} Occupied · {vacant} Vacant
                    <span className="float-right text-slate-400">{inr(room.monthly_rent)}/bed</span>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Bed detail */}
      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `Bed ${selected.bed_number}` : ""}
      >
        {selected && (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Badge
                tone={
                  selected.status === "available"
                    ? "green"
                    : selected.status === "occupied"
                      ? "red"
                      : selected.status === "reserved"
                        ? "amber"
                        : "grey"
                }
              >
                {selected.status}
              </Badge>
              <span className="text-sm text-slate-500">
                {rooms.find((r) => r.id === selected.room_id)?.room_number
                  ? `Room ${rooms.find((r) => r.id === selected.room_id)?.room_number}`
                  : ""}
              </span>
            </div>

            {selectedInmate ? (
              <div className="space-y-2 rounded-lg bg-slate-50 p-3 text-sm">
                <p className="text-base font-semibold">{selectedInmate.full_name}</p>
                <p>Mobile: {selectedInmate.mobile}</p>
                <p>Rent: {inr(selectedInmate.monthly_rent)} / month</p>
                <p>Joined: {selectedInmate.join_date}</p>
                <Link href={`/inmates/${selectedInmate.id}`} className="btn-primary mt-2 w-full">
                  Open inmate record
                </Link>
              </div>
            ) : (
              <div className="space-y-2">
                <Link
                  href={`/inmates/new?bed=${selected.id}&room=${selected.room_id}`}
                  className="btn-primary w-full"
                >
                  Admit an inmate to this bed
                </Link>
                {editable && (
                  <p className="text-xs text-slate-500">
                    Owner and manager can also change the bed status below.
                  </p>
                )}
              </div>
            )}

            {editable && !selectedInmate && (
              <div className="grid grid-cols-2 gap-2">
                <button className="btn-ghost" onClick={() => setBedStatus("available")}>Mark available</button>
                <button className="btn-ghost" onClick={() => setBedStatus("reserved")}>Mark reserved</button>
                <button className="btn-ghost" onClick={() => setBedStatus("maintenance")}>Maintenance</button>
                <button className="btn-ghost" onClick={() => setBedStatus("occupied")}>Mark occupied</button>
              </div>
            )}

            {selectedInmate && editable && (
              <Link href={`/vacating?inmate=${selectedInmate.id}`} className="btn-ghost w-full">
                Start check-out
              </Link>
            )}
          </div>
        )}
      </Modal>

      {/* Add room / first room of a new floor */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title={`Add Room — ${floorLabel(addFloorNo)}`}
      >
        <form onSubmit={saveRoom} className="space-y-3">
          {!floors.includes(addFloorNo) && (
            <p className="rounded-lg bg-orange-50 px-3 py-2 text-xs text-orange-800">
              This is a new floor. Save the first room to create {floorLabel(addFloorNo)}.
            </p>
          )}
          <Field label="Room number" required hint="For example 101, G-01 or A-12">
            <input className="field" value={newNumber} onChange={(e) => setNewNumber(e.target.value)} required autoFocus />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Sharing" hint="Beds in this room">
              <select className="field" value={newSharing} onChange={(e) => setNewSharing(Number(e.target.value))}>
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                  <option key={n} value={n}>{n} sharing</option>
                ))}
              </select>
            </Field>
            <Field label="Rent per bed (₹)" required>
              <input
                className="field"
                inputMode="numeric"
                value={newRent}
                onChange={(e) => setNewRent(Number(e.target.value.replace(/\D/g, "") || 0))}
                required
              />
            </Field>
          </div>
          <ErrorText>{error}</ErrorText>
          <button className="btn-primary w-full" disabled={busy}>
            {busy ? "Saving…" : "Add room and beds"}
          </button>
        </form>
      </Modal>

      {/* Remove room chooser */}
      <Modal
        open={removeOpen}
        onClose={() => setRemoveOpen(false)}
        title={`Remove Room — ${floorLabel(floor)}`}
      >
        <ErrorText>{error}</ErrorText>
        {floorRooms.length === 0 ? (
          <p className="text-sm text-slate-500">No rooms on this floor.</p>
        ) : (
          <div className="mt-3 space-y-2">
            {floorRooms.map((r) => {
              const { occupied, total } = roomStats(r);
              return (
                <div
                  key={r.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 px-3 py-2"
                >
                  <div>
                    <p className="text-sm font-semibold">Room {r.room_number}</p>
                    <p className="text-xs text-slate-500">
                      {total} beds · {occupied} occupied
                    </p>
                  </div>
                  <button
                    className="btn-ghost text-rose-600 hover:border-rose-300 hover:bg-rose-50"
                    onClick={() => removeRoom(r)}
                  >
                    <Icon d={D_TRASH} /> Remove
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </Modal>
    </div>
  );
}
