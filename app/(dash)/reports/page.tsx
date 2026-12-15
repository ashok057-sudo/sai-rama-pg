"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { useBranch } from "@/components/branch";
import { Card, ErrorText } from "@/components/ui";
import { downloadCsv, monthOptions } from "@/lib/format";

type Report = {
  key: string;
  title: string;
  desc: string;
  run: (month: string, branchId: string) => Promise<{ name: string; rows: Record<string, unknown>[] }>;
};

async function fetchAll(table: string, select = "*", filters: (q: any) => any = (q) => q) {
  const { data, error } = await filters(supabase().from(table).select(select));
  if (error) throw new Error(error.message);
  return (data || []) as any[];
}

const REPORTS: Report[] = [
  {
    key: "inmates",
    title: "Inmate list",
    desc: "All inmates with room, rent and status.",
    run: async (_month, branchId) => {
      const [rows, rooms] = await Promise.all([
        fetchAll("inmates", "*", (q) => q.eq("branch_id", branchId).order("full_name")),
        fetchAll("rooms", "id, room_number", (q) => q.eq("branch_id", branchId)),
      ]);
      const roomNo = (id: string) => rooms.find((r) => r.id === id)?.room_number || "";
      return {
        name: "inmate-list",
        rows: rows.map((i) => ({
          Code: i.code,
          Name: i.full_name,
          Mobile: i.mobile,
          Room: roomNo(i.room_id),
          Rent: i.monthly_rent,
          Advance: i.advance_paid,
          Joined: i.join_date,
          Status: i.status,
          Vacated: i.vacate_date || "",
        })),
      };
    },
  },
  {
    key: "occupancy",
    title: "Room occupancy",
    desc: "Every room with beds used and free.",
    run: async (_month, branchId) => {
      const [rooms, beds] = await Promise.all([
        fetchAll("rooms", "*", (q) => q.eq("branch_id", branchId).order("room_number")),
        fetchAll("beds", "*"),
      ]);
      return {
        name: "occupancy",
        rows: rooms.map((r) => {
          const rb = beds.filter((b) => b.room_id === r.id);
          return {
            Floor: r.floor,
            Room: r.room_number,
            Sharing: r.sharing_capacity,
            Rent: r.monthly_rent,
            TotalBeds: rb.length,
            Occupied: rb.filter((b) => b.status === "occupied").length,
            Available: rb.filter((b) => b.status === "available").length,
            Maintenance: rb.filter((b) => b.status === "maintenance").length,
          };
        }),
      };
    },
  },
  {
    key: "collection",
    title: "Rent collection",
    desc: "Money received in the chosen month.",
    run: async (month, branchId) => {
      const start = month.slice(0, 8) + "01";
      const end = new Date(month);
      end.setMonth(end.getMonth() + 1);
      const endStr = end.toISOString().slice(0, 10);
      const inmates = await fetchAll("inmates", "id, full_name, mobile", (q) => q.eq("branch_id", branchId));
      const ids = inmates.map((i) => i.id);
      const pays = ids.length
        ? await fetchAll("payments", "*", (q) => q.in("inmate_id", ids).gte("paid_on", start).lt("paid_on", endStr))
        : [];
      return {
        name: `collection-${month.slice(0, 7)}`,
        rows: pays.map((p) => ({
          Receipt: p.receipt_no,
          Date: p.paid_on,
          Inmate: inmates.find((i) => i.id === p.inmate_id)?.full_name || "",
          Mobile: inmates.find((i) => i.id === p.inmate_id)?.mobile || "",
          Amount: p.amount,
          Method: p.method,
          Reference: p.reference || "",
        })),
      };
    },
  },
  {
    key: "pending",
    title: "Pending payments",
    desc: "Unpaid and part-paid rent up to this month.",
    run: async (month, branchId) => {
      const rows = await fetchAll("v_pending_payments", "*", (q) =>
        q.eq("branch_id", branchId).lte("period_month", month),
      );
      return {
        name: "pending-payments",
        rows: rows.map((r) => ({
          Month: r.period_month,
          Inmate: r.full_name,
          Mobile: r.mobile,
          Room: r.room_number || "",
          Rent: r.rent_amount,
          Paid: r.amount_paid,
          Balance: r.pending_amount,
          Due: r.due_date,
        })),
      };
    },
  },
  {
    key: "expenses",
    title: "Expenses",
    desc: "All expenses in the chosen month.",
    run: async (month, branchId) => {
      const start = month.slice(0, 8) + "01";
      const end = new Date(month);
      end.setMonth(end.getMonth() + 1);
      const rows = await fetchAll("expenses", "*", (q) =>
        q.eq("branch_id", branchId).gte("expense_date", start).lt("expense_date", end.toISOString().slice(0, 10)),
      );
      return {
        name: `expenses-${month.slice(0, 7)}`,
        rows: rows.map((e) => ({
          Date: e.expense_date,
          Category: e.category,
          Description: e.description || "",
          Amount: e.amount,
          Method: e.method,
          Vendor: e.vendor_name || "",
        })),
      };
    },
  },
  {
    key: "profit",
    title: "Profit and loss",
    desc: "Last 12 months of income, expenses and pending rent.",
    run: async (_month, branchId) => {
      const rows = await fetchAll("v_monthly_finance", "*", (q) => q.eq("branch_id", branchId));
      return {
        name: "profit-and-loss",
        rows: rows.map((r) => ({
          Month: r.month,
          RentCollected: r.rent_collected,
          OtherIncome: r.other_income,
          TotalIncome: r.total_income,
          Expenses: r.total_expenses,
          Profit: Number(r.total_income) - Number(r.total_expenses),
          PendingRent: r.pending_rent,
        })),
      };
    },
  },
  {
    key: "vacating",
    title: "Admissions and vacating",
    desc: "Inmates who joined or left in the chosen month.",
    run: async (month, branchId) => {
      const start = month.slice(0, 8) + "01";
      const end = new Date(month);
      end.setMonth(end.getMonth() + 1);
      const endStr = end.toISOString().slice(0, 10);
      const rows = await fetchAll("inmates", "*", (q) => q.eq("branch_id", branchId));
      return {
        name: `admissions-${month.slice(0, 7)}`,
        rows: rows
          .filter((i) => (i.join_date >= start && i.join_date < endStr) || (i.vacate_date && i.vacate_date >= start && i.vacate_date < endStr))
          .map((i) => ({
            Inmate: i.full_name,
            Mobile: i.mobile,
            Joined: i.join_date,
            Vacated: i.vacate_date || "",
            Rent: i.monthly_rent,
          })),
      };
    },
  },
  {
    key: "audit",
    title: "Staff activity",
    desc: "Who added, changed or removed records.",
    run: async () => {
      const rows = await fetchAll("audit_log", "*", (q) => q.order("changed_at", { ascending: false }).limit(500));
      return {
        name: "staff-activity",
        rows: rows.map((a) => ({
          Time: a.changed_at,
          Table: a.table_name,
          Action: a.action,
          Record: a.record_id,
          User: a.changed_by || "",
        })),
      };
    },
  },
];

export default function ReportsPage() {
  const { branchId, branch } = useBranch();
  const [month, setMonth] = useState(monthOptions(1)[0].value);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  async function run(r: Report, format: "csv" | "xlsx") {
    if (!branchId) return;
    setBusy(r.key + format);
    setError("");
    try {
      const { name, rows } = await r.run(month, branchId);
      if (rows.length === 0) {
        setError("This report has no rows for the chosen period.");
      } else if (format === "csv") {
        downloadCsv(name, rows);
      } else {
        const XLSX = await import("xlsx");
        const sheet = XLSX.utils.json_to_sheet(rows);
        const book = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(book, sheet, "Report");
        XLSX.writeFile(book, name + ".xlsx");
      }
    } catch (e: any) {
      setError(e.message || "Could not build the report.");
    }
    setBusy("");
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold md:text-2xl">Reports</h1>
          <p className="text-sm text-slate-500">
            {branch ? branch.name + " · " : ""}Download as CSV or Excel. Use print for PDF.
          </p>
        </div>
        <select className="field w-52" value={month} onChange={(e) => setMonth(e.target.value)}>
          {monthOptions(24).map((m) => (
            <option key={m.value} value={m.value}>{m.label}</option>
          ))}
        </select>
      </div>

      <ErrorText>{error}</ErrorText>

      <div className="grid gap-3 sm:grid-cols-2">
        {REPORTS.map((r) => (
          <Card key={r.key}>
            <p className="font-semibold">{r.title}</p>
            <p className="mt-1 text-sm text-slate-500">{r.desc}</p>
            <div className="mt-3 flex gap-2">
              <button className="btn-ghost flex-1" disabled={busy === r.key + "csv"} onClick={() => run(r, "csv")}>
                CSV
              </button>
              <button className="btn-ghost flex-1" disabled={busy === r.key + "xlsx"} onClick={() => run(r, "xlsx")}>
                Excel
              </button>
              <button
                className="btn-primary flex-1"
                onClick={async () => {
                  await run(r, "xlsx");
                  window.print();
                }}
              >
                PDF
              </button>
            </div>
          </Card>
        ))}
      </div>

      <Card title="Money at a glance">
        <p className="text-sm text-slate-600">
          Rent collected and expenses come from the Income &amp; Profit page. Pending rent is kept
          separate and is never counted as received money.
        </p>
      </Card>
    </div>
  );
}
