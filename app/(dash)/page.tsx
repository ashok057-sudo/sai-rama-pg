"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { supabase } from "@/lib/supabase";
import { ensureInvoices, loadBedSummary, loadFinance, totalPending } from "@/lib/data";
import { cx, inr, monthLabel, thisMonth, today } from "@/lib/format";
import { Card, Stat, Spinner } from "@/components/ui";
import { useAuth } from "@/components/auth";
import { useBranch } from "@/components/branch";
import type { BedSummary, MonthFinance } from "@/lib/types";

interface Extra {
  admissionsMonth: number;
  vacatedMonth: number;
  todayIn: number;
  todayOut: number;
  pending: number;
}

interface RoomBedCount {
  id: string;
  floor: number;
  room: string;
  occupied: number;
  vacant: number;
}

const ordinal = (n: number) => {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};
const floorLabel = (f: number) => (f === 0 ? "Ground Floor" : `${ordinal(f)} Floor`);

function BedStat({
  title,
  label,
  value,
  tone,
  icon,
  hint,
  items,
  unit,
  align = "left",
  open,
  onOpen,
  onClose,
}: {
  title: string;
  label: string;
  value: ReactNode;
  tone: "good" | "bad";
  icon: string;
  hint?: string;
  items: { id: string; text: string; count: number }[];
  unit: string;
  align?: "left" | "right";
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  return (
    <div
      ref={ref}
      className="relative"
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") onOpen();
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === "mouse") onClose();
      }}
    >
      <button
        type="button"
        onClick={() => (open ? onClose() : onOpen())}
        aria-expanded={open}
        aria-label={`${label}: show room details`}
        className="block w-full cursor-pointer rounded-xl text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
      >
        <Stat label={label} value={value} tone={tone} icon={icon} hint={hint} />
      </button>
      {open && (
        <div className={"absolute top-full z-30 pt-2 " + (align === "right" ? "right-0" : "left-0")}>
          <div className="w-72 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-white p-3 shadow-xl">
            <p className="px-2 pb-2 text-sm font-bold text-slate-900">{title}</p>
            {items.length === 0 ? (
              <p className="px-2 py-3 text-sm text-slate-500">No rooms with {unit} beds.</p>
            ) : (
              <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto">
                {items.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-3 px-2 py-2 text-sm">
                    <span className="truncate text-slate-700">{r.text}</span>
                    <span className={cx("shrink-0 font-semibold", tone === "good" ? "text-emerald-600" : "text-rose-600")}>
                      {r.count} {unit}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function DashboardPage() {
  const { profile, role } = useAuth();
  const { branchId, branch } = useBranch();
  const [beds, setBeds] = useState<BedSummary | null>(null);
  const [roomBeds, setRoomBeds] = useState<RoomBedCount[]>([]);
  const [openPop, setOpenPop] = useState<"occupied" | "available" | null>(null);
  const [fin, setFin] = useState<MonthFinance[]>([]);
  const [extra, setExtra] = useState<Extra>({
    admissionsMonth: 0,
    vacatedMonth: 0,
    todayIn: 0,
    todayOut: 0,
    pending: 0,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!branchId) return;
    (async () => {
      const month = thisMonth();
      await ensureInvoices(month, branchId).catch(() => null);

      const [{ data: inMonth }, { data: vac }, { data: tIn }, { data: tOut, error }] =
        await Promise.all([
          supabase().from("inmates").select("id", { count: "exact", head: true }).eq("branch_id", branchId).gte("join_date", month),
          supabase().from("inmates").select("id", { count: "exact", head: true }).eq("branch_id", branchId).gte("vacate_date", month),
          supabase().from("inmates").select("id", { count: "exact", head: true }).eq("branch_id", branchId).eq("join_date", today()),
          supabase().from("inmates").select("id", { count: "exact", head: true }).eq("branch_id", branchId).eq("vacate_date", today()),
        ]);

      const [{ data: roomRows }, { data: bedRows }] = await Promise.all([
        supabase()
          .from("rooms")
          .select("id, room_number, floor")
          .eq("branch_id", branchId)
          .eq("is_active", true)
          .order("room_number"),
        supabase().from("beds").select("room_id, status"),
      ]);
      const allBeds = (bedRows || []) as { room_id: string; status: string }[];
      setRoomBeds(
        ((roomRows || []) as { id: string; room_number: string; floor: number }[]).map((r) => {
          const rb = allBeds.filter((b) => b.room_id === r.id);
          return {
            id: r.id,
            floor: r.floor,
            room: r.room_number,
            occupied: rb.filter((b) => b.status === "occupied").length,
            vacant: rb.filter((b) => b.status === "available").length,
          };
        }),
      );

      const [b, f, p] = await Promise.all([
        loadBedSummary(branchId),
        loadFinance(6, branchId),
        totalPending(branchId),
      ]);
      setBeds(b);
      setFin(f);
      setExtra({
        admissionsMonth: inMonth?.length ?? 0,
        vacatedMonth: vac?.length ?? 0,
        todayIn: tIn?.length ?? 0,
        todayOut: error ? 0 : (tOut?.length ?? 0),
        pending: p,
      });
      setLoading(false);
    })();
  }, [branchId]);

  const sortRooms = (list: RoomBedCount[]) =>
    [...list].sort(
      (a, b) =>
        a.floor - b.floor ||
        a.room.localeCompare(b.room, undefined, { numeric: true, sensitivity: "base" }),
    );
  const occupiedRooms = useMemo(
    () =>
      sortRooms(roomBeds.filter((r) => r.occupied > 0)).map((r) => ({
        id: r.id,
        text: `${floorLabel(r.floor)} - Room ${r.room}`,
        count: r.occupied,
      })),
    [roomBeds],
  );
  const vacantRooms = useMemo(
    () =>
      sortRooms(roomBeds.filter((r) => r.vacant > 0)).map((r) => ({
        id: r.id,
        text: `${floorLabel(r.floor)} - Room ${r.room}`,
        count: r.vacant,
      })),
    [roomBeds],
  );

  if (loading) return <Spinner />;

  const now = fin[0] || {
    month: thisMonth(),
    rent_collected: 0,
    other_income: 0,
    total_income: 0,
    total_expenses: 0,
    pending_rent: 0,
  };
  const profit = now.total_income - now.total_expenses;
  const chart = [...fin].reverse().map((m) => ({ ...m, name: monthLabel(m.month).split(" ")[0] }));
  const pie = [
    { name: "Occupied", value: beds?.occupied_beds || 0, fill: "#dc2626" },
    { name: "Available", value: beds?.available_beds || 0, fill: "#3b82f6" },
    { name: "Reserved", value: beds?.reserved_beds || 0, fill: "#f59e0b" },
    { name: "Maintenance", value: beds?.maintenance_beds || 0, fill: "#94a3b8" },
  ];

  return (
    <div className="space-y-4">
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-brand-900 via-brand-800 to-brand-600 p-5 text-white shadow-soft sm:p-6">
        <div className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-white/10" />
        <div className="pointer-events-none absolute -bottom-16 right-24 h-40 w-40 rounded-full bg-brand-400/20 blur-2xl" />
        <div className="relative">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-brand-100/80">Dashboard</p>
          <h1 className="mt-1 text-2xl font-bold md:text-3xl">Namaste, {profile?.full_name}</h1>
          <p className="mt-1 text-sm text-brand-50/85">
            {branch?.name || "Sai Rama Men's PG"} · {role}
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full bg-white/15 px-3 py-1 font-medium text-white ring-1 ring-white/15">
              {new Date().toLocaleDateString("en-IN", { dateStyle: "full" })}
            </span>
            {role !== "staff" && extra.pending > 0 && (
              <Link
                href="/payments"
                className="rounded-full bg-amber-300/20 px-3 py-1 font-semibold text-amber-100 ring-1 ring-amber-200/30 hover:bg-amber-300/30"
              >
                Pending rent {inr(extra.pending)} →
              </Link>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Total Rooms" value={beds?.total_rooms ?? 0} icon="▤" />
        <Stat label="Total Beds" value={beds?.total_beds ?? 0} icon="▦" />
        <BedStat
          title="Occupied Beds Details"
          label="Occupied Beds"
          value={beds?.occupied_beds ?? 0}
          tone="bad"
          icon="◉"
          hint="Hover or tap for room list"
          items={occupiedRooms}
          unit="occupied"
          align="left"
          open={openPop === "occupied"}
          onOpen={() => setOpenPop("occupied")}
          onClose={() => setOpenPop(null)}
        />
        <BedStat
          title="Vacant Beds Details"
          label="Available Beds"
          value={beds?.available_beds ?? 0}
          tone="good"
          icon="✓"
          hint="Hover or tap for room list"
          items={vacantRooms}
          unit="vacant"
          align="right"
          open={openPop === "available"}
          onOpen={() => setOpenPop("available")}
          onClose={() => setOpenPop(null)}
        />
        <Stat label="Active Inmates" value={beds?.active_inmates ?? 0} icon="☺" />
        <Stat label="New Admissions" value={extra.admissionsMonth} hint="This month" icon="＋" />
        <Stat label="Vacated" value={extra.vacatedMonth} hint="This month" icon="⤺" />
        <Stat label="Today In / Out" value={`${extra.todayIn} / ${extra.todayOut}`} hint="Admissions / Vacations" icon="⇄" />
      </div>

      {role !== "staff" && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="Rent Collected" value={inr(now.rent_collected)} hint={monthLabel(now.month)} tone="good" icon="₹" />
          <Stat label="Other Income" value={inr(now.other_income)} hint="Not rent" icon="✚" />
          <Stat label="Expenses" value={inr(now.total_expenses)} tone="bad" icon="↧" />
          <Stat label="Net Profit" value={inr(profit)} tone={profit >= 0 ? "good" : "bad"} icon="▲" />
          <Stat label="Pending Rent" value={inr(extra.pending)} tone="warn" hint="Not counted as income" icon="◷" />
          <Stat label="Received Income" value={inr(now.total_income)} hint="Rent collected + other" icon="◔" />
          <Stat
            label="Occupancy"
            value={`${beds && beds.total_beds ? Math.round((beds.occupied_beds / beds.total_beds) * 100) : 0}%`}
            icon="◉"
          />
          <Stat label="Revenue (Rent)" value={inr(now.rent_collected)} hint="This month" icon="◆" />
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Collection vs Expenses" className="lg:col-span-2">
          {chart.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">No data yet. Add payments and expenses.</p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer>
                <BarChart data={chart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" fontSize={12} />
                  <YAxis fontSize={12} width={60} />
                  <Tooltip formatter={(v: any) => inr(Number(v))} />
                  <Bar dataKey="total_income" name="Income" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="total_expenses" name="Expenses" fill="#f04343" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card title="Bed Status">
          <div className="h-52 w-full">
            <ResponsiveContainer>
              <PieChart>
                <Pie data={pie} dataKey="value" nameKey="name" innerRadius={45} outerRadius={75}>
                  {pie.map((p) => (
                    <Cell key={p.name} fill={p.fill} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2 text-sm">
            {pie.map((p) => (
              <div key={p.name} className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: p.fill }} />
                <span className="text-slate-600">{p.name}</span>
                <span className="ml-auto font-semibold">{p.value}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Card title="Net Cash Flow (last 6 months)">
        <div className="h-56 w-full">
          <ResponsiveContainer>
            <LineChart data={chart}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="name" fontSize={12} />
              <YAxis fontSize={12} width={60} />
              <Tooltip formatter={(v: any) => inr(Number(v))} />
              <Line type="monotone" dataKey="total_income" name="Income" stroke="#1d4ed8" strokeWidth={2} />
              <Line type="monotone" dataKey="pending_rent" name="Pending" stroke="#f59e0b" strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <div className={cx("grid gap-3", role === "owner" || role === "manager" ? "grid-cols-2 lg:grid-cols-5" : "sm:grid-cols-3")}>
        <Link href="/inmates/new" className="card flex items-center gap-3 transition hover:-translate-y-0.5 hover:border-brand-300">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-base text-brand-700">＋</span>
          <span className="font-medium">New Admission</span>
        </Link>
        <Link href="/payments" className="card flex items-center gap-3 transition hover:-translate-y-0.5 hover:border-brand-300">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-base text-blue-700">₹</span>
          <span className="font-medium">Collect Rent</span>
        </Link>
        <Link href="/complaints" className="card flex items-center gap-3 transition hover:-translate-y-0.5 hover:border-brand-300">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-base text-amber-700">✎</span>
          <span className="font-medium">Complaints</span>
        </Link>
        {(role === "owner" || role === "manager") && (
          <>
            <Link href="/rooms/setup" className="card flex items-center gap-3 transition hover:-translate-y-0.5 hover:border-brand-300">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-base text-sky-700">▤</span>
              <span className="font-medium">Room setup</span>
            </Link>
            <Link href="/settings" className="card flex items-center gap-3 transition hover:-translate-y-0.5 hover:border-brand-300">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-base text-slate-700">⚙</span>
              <span className="font-medium">Branches</span>
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
