"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/components/auth";
import { useBranch } from "@/components/branch";
import { Badge, Card, ErrorText, Modal, Spinner } from "@/components/ui";
import { cx, inr } from "@/lib/format";
import type { Bed, BedStatus, Inmate, Room } from "@/lib/types";

const floorName = (f: number) => (f === 0 ? "Ground" : `${f} Floor`);

const BED_STYLE: Record<BedStatus, string> = {
  available: "border-brand-500 bg-brand-50 text-brand-800",
  occupied: "border-red-400 bg-red-50 text-red-700",
  reserved: "border-amber-400 bg-amber-50 text-amber-800",
  maintenance: "border-slate-300 bg-slate-100 text-slate-500",
};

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
      .subscribe();
    return () => {
      supabase().removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [branchId]);

  const floors = useMemo(
    () => Array.from(new Set(rooms.map((r) => r.floor))).sort((a, b) => a - b),
    [rooms],
  );
  const floorRooms = useMemo(() => rooms.filter((r) => r.floor === floor), [rooms, floor]);

  useEffect(() => {
    if (floors.length > 0 && !floors.includes(floor)) setFloor(floors[0]);
  }, [floors, floor]);
  const bedOf = (roomId: string) => beds.filter((b) => b.room_id === roomId);
  const inmateOf = (bedId: string) => inmates.find((i) => i.bed_id === bedId);
  const selectedInmate = selected ? inmateOf(selected.id) : undefined;

  async function setBedStatus(status: BedStatus) {
    if (!selected || !editable) return;
    await supabase().from("beds").update({ status }).eq("id", selected.id);
    setSelected(null);
    load();
  }

  if (loading) return <Spinner />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold md:text-2xl">Rooms &amp; Beds</h1>
          <p className="text-sm text-slate-500">
            {branch ? branch.name + " · " : ""}Tap a bed to see the inmate, or to admit someone into a vacant bed.
          </p>
        </div>
        {editable && (
          <Link href="/rooms/setup" className="btn-ghost">
            Room setup
          </Link>
        )}
      </div>

      <ErrorText>{error}</ErrorText>

      <div className="flex gap-2 overflow-x-auto pb-1">
        {floors.map((f) => (
          <button
            key={f}
            onClick={() => setFloor(f)}
            className={cx(
              "whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium",
              floor === f ? "bg-brand-600 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200",
            )}
          >
            {floorName(f)}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-3 text-xs text-slate-600">
        <span className="flex items-center gap-1"><span className="h-3 w-3 rounded border-2 border-brand-500 bg-brand-50" /> Available</span>
        <span className="flex items-center gap-1"><span className="h-3 w-3 rounded border-2 border-red-400 bg-red-50" /> Occupied</span>
        <span className="flex items-center gap-1"><span className="h-3 w-3 rounded border-2 border-amber-400 bg-amber-50" /> Reserved</span>
        <span className="flex items-center gap-1"><span className="h-3 w-3 rounded border-2 border-slate-300 bg-slate-100" /> Maintenance</span>
      </div>

      {floors.length === 0 && <Card>No rooms yet. Open Room setup and add a floor.</Card>}
      {floors.length > 0 && floorRooms.length === 0 && <Card>No rooms on this floor.</Card>}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {floorRooms.map((room) => {
          const roomBeds = bedOf(room.id);
          const occupied = roomBeds.filter((b) => b.status === "occupied").length;
          return (
            <Card key={room.id}>
              <div className="mb-2 flex items-center justify-between">
                <div>
                  <p className="text-base font-semibold">Room {room.room_number}</p>
                  <p className="text-xs text-slate-500">
                    {room.sharing_capacity} sharing · {inr(room.monthly_rent)}/month
                  </p>
                </div>
                <Badge tone={occupied === roomBeds.length ? "red" : "green"}>
                  {occupied}/{roomBeds.length} full
                </Badge>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {roomBeds.map((b) => (
                  <button
                    key={b.id}
                    onClick={() => setSelected(b)}
                    className={cx(
                      "flex h-14 flex-col items-center justify-center rounded-lg border-2 text-[11px] font-semibold",
                      BED_STYLE[b.status],
                    )}
                  >
                    <span>{b.bed_number}</span>
                    <span className="text-[9px] font-normal">
                      {b.status === "occupied" ? "Occupied" : b.status === "available" ? "Free" : b.status === "reserved" ? "Reserved" : "Repair"}
                    </span>
                  </button>
                ))}
              </div>
            </Card>
          );
        })}
      </div>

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
    </div>
  );
}
