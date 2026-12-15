"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/components/auth";
import { useBranch } from "@/components/branch";
import { Badge, Card, Empty, ErrorText, Spinner, TableWrap } from "@/components/ui";
import { dateLabel, inr } from "@/lib/format";
import type { Inmate, Room } from "@/lib/types";

export default function InmatesPage() {
  const { can } = useAuth();
  const { branchId, branch } = useBranch();
  const [rows, setRows] = useState<Inmate[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<"active" | "vacated" | "all">("active");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!branchId) return;
    (async () => {
      const [{ data, error }, { data: r }] = await Promise.all([
        supabase().from("inmates").select("*").eq("branch_id", branchId).order("full_name"),
        supabase().from("rooms").select("*").eq("branch_id", branchId),
      ]);
      if (error) setError(error.message);
      setRows((data || []) as Inmate[]);
      setRooms((r || []) as Room[]);
      setLoading(false);
    })();
  }, [branchId]);

  const roomNo = (id: string | null) => rooms.find((r) => r.id === id)?.room_number || "—";

  const filtered = rows.filter((i) => {
    if (status !== "all" && i.status !== status) return false;
    if (!q.trim()) return true;
    const s = q.toLowerCase();
    return (
      i.full_name.toLowerCase().includes(s) ||
      i.mobile.includes(s) ||
      roomNo(i.room_id).toLowerCase().includes(s) ||
      (i.code || "").toLowerCase().includes(s)
    );
  });

  if (loading) return <Spinner />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold md:text-2xl">Inmates</h1>
          <p className="text-sm text-slate-500">
            {branch ? branch.name + " · " : ""}{filtered.length} record(s)
          </p>
        </div>
        {can(["owner", "manager"]) && (
          <Link href="/inmates/new" className="btn-primary">＋ New Admission</Link>
        )}
      </div>

      <ErrorText>{error}</ErrorText>

      <Card>
        <div className="mb-3 flex flex-col gap-2 sm:flex-row">
          <input
            className="field"
            placeholder="Search name, mobile, room, bed or code"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <select className="field sm:w-44" value={status} onChange={(e) => setStatus(e.target.value as any)}>
            <option value="active">Active</option>
            <option value="vacated">Vacated</option>
            <option value="all">All records</option>
          </select>
        </div>

        {filtered.length === 0 ? (
          <Empty text="No inmates match this search." />
        ) : (
          <TableWrap>
            <thead>
              <tr>
                <th className="th">Name</th>
                <th className="th">Mobile</th>
                <th className="th">Room / Bed</th>
                <th className="th">Rent</th>
                <th className="th">Joined</th>
                <th className="th">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((i) => (
                <tr key={i.id} className="hover:bg-slate-50">
                  <td className="td">
                    <Link href={`/inmates/${i.id}`} className="font-medium text-brand-700 hover:underline">
                      {i.full_name}
                    </Link>
                    <div className="text-xs text-slate-500">{i.code || "—"}</div>
                  </td>
                  <td className="td">{i.mobile}</td>
                  <td className="td">{roomNo(i.room_id)}</td>
                  <td className="td">{inr(i.monthly_rent)}</td>
                  <td className="td">{dateLabel(i.join_date)}</td>
                  <td className="td">
                    {i.status === "active" ? <Badge tone="green">Active</Badge> : <Badge tone="grey">Vacated</Badge>}
                  </td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </Card>
    </div>
  );
}
