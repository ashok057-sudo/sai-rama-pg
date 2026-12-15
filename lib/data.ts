import { supabase } from "./supabase";
import { addMonths } from "./format";
import type { BedSummary, InvoiceBalance, MonthFinance } from "./types";

/** Create this month's rent bill for every active inmate in a branch that has none yet. */
export async function ensureInvoices(month: string, branchId?: string | null): Promise<void> {
  const db = supabase();

  const inmatesQuery = db
    .from("inmates")
    .select("id, room_id, monthly_rent, due_day")
    .eq("status", "active");
  if (branchId) inmatesQuery.eq("branch_id", branchId);

  const [{ data: inmates }, { data: existing }] = await Promise.all([
    inmatesQuery,
    db.from("rent_invoices").select("inmate_id").eq("period_month", month),
  ]);

  const have = new Set((existing || []).map((r: any) => r.inmate_id));
  const todo = ((inmates || []) as any[]).filter((i) => !have.has(i.id));
  if (todo.length === 0) return;

  const prevMonth = addMonths(month, -1);
  const { data: prevRows } = await db
    .from("v_invoice_balance")
    .select("inmate_id, balance")
    .eq("period_month", prevMonth);

  const carry = new Map<string, number>();
  ((prevRows || []) as any[]).forEach((r) => {
    const b = Number(r.balance || 0);
    if (b > 0) carry.set(r.inmate_id, b);
  });

  const rows = todo.map((i) => {
    const day = Math.min(Math.max(Number(i.due_day) || 5, 1), 28);
    return {
      inmate_id: i.id,
      room_id: i.room_id,
      period_month: month,
      due_date: `${month.slice(0, 8)}${String(day).padStart(2, "0")}`,
      rent_amount: Number(i.monthly_rent || 0),
      carry_forward: carry.get(i.id) || 0,
    };
  });

  await db.from("rent_invoices").insert(rows);
}

export async function loadBedSummary(branchId?: string | null): Promise<BedSummary | null> {
  let query = supabase().from("v_bed_summary").select("*");
  if (branchId) query = query.eq("branch_id", branchId);
  const { data } = await query.maybeSingle();
  return (data as BedSummary) || null;
}

export async function loadFinance(months = 12, branchId?: string | null): Promise<MonthFinance[]> {
  let query = supabase()
    .from("v_monthly_finance")
    .select("*")
    .order("month", { ascending: false })
    .limit(months);
  if (branchId) query = query.eq("branch_id", branchId);
  const { data } = await query;
  return ((data || []) as MonthFinance[]).map((r) => ({
    ...r,
    rent_collected: Number(r.rent_collected),
    other_income: Number(r.other_income),
    total_income: Number(r.total_income),
    total_expenses: Number(r.total_expenses),
    pending_rent: Number(r.pending_rent),
  }));
}

export async function loadInvoices(
  month: string,
  branchId?: string | null,
): Promise<InvoiceBalance[]> {
  let query = supabase()
    .from("v_invoice_balance")
    .select("*")
    .eq("period_month", month)
    .order("balance", { ascending: false });
  if (branchId) query = query.eq("branch_id", branchId);
  const { data } = await query;
  return (data || []) as InvoiceBalance[];
}

export async function totalPending(branchId?: string | null): Promise<number> {
  let query = supabase().from("v_pending_payments").select("pending_amount");
  if (branchId) query = query.eq("branch_id", branchId);
  const { data } = await query;
  return ((data || []) as any[]).reduce((s, r) => s + Number(r.pending_amount || 0), 0);
}

export async function nextReceiptNo(): Promise<string> {
  const d = new Date();
  const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}`;
  const { count } = await supabase()
    .from("payments")
    .select("id", { count: "exact", head: true })
    .like("receipt_no", `R${stamp}-%`);
  return `R${stamp}-${String((count || 0) + 1).padStart(4, "0")}`;
}

export async function uploadFile(
  bucket: "inmate-photos" | "id-proofs" | "bills" | "complaints",
  file: File,
  prefix: string,
): Promise<string | null> {
  const ext = file.name.split(".").pop() || "bin";
  const path = `${prefix}-${Date.now()}.${ext}`;
  const { error } = await supabase().storage.from(bucket).upload(path, file, { upsert: true });
  if (error) return null;
  return path;
}

export async function signedUrl(bucket: string, path: string | null): Promise<string | null> {
  if (!path) return null;
  const { data } = await supabase().storage.from(bucket).createSignedUrl(path, 3600);
  return data?.signedUrl || null;
}
