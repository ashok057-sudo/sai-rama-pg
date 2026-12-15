"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { useBranch } from "@/components/branch";
import { Card, Empty, ErrorText, Field, Spinner, Stat } from "@/components/ui";
import { inr, today } from "@/lib/format";
import type { Inmate } from "@/lib/types";

function CheckoutForm() {
  const params = useSearchParams();
  const { branchId, branch } = useBranch();
  const preset = params.get("inmate");

  const [inmates, setInmates] = useState<Inmate[]>([]);
  const [inmateId, setInmateId] = useState(preset || "");
  const [pending, setPending] = useState(0);
  const [requestDate, setRequestDate] = useState(today());
  const [lastDay, setLastDay] = useState(today());
  const [deductions, setDeductions] = useState("0");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<{ name: string; net: number } | null>(null);

  useEffect(() => {
    if (!branchId) return;
    (async () => {
      const { data } = await supabase()
        .from("inmates")
        .select("*")
        .eq("branch_id", branchId)
        .eq("status", "active")
        .order("full_name");
      setInmates((data || []) as Inmate[]);
      setLoading(false);
    })();
  }, [branchId]);

  const inmate = inmates.find((i) => i.id === inmateId);

  useEffect(() => {
    (async () => {
      if (!inmateId) return setPending(0);
      const { data } = await supabase()
        .from("v_invoice_balance")
        .select("balance")
        .eq("inmate_id", inmateId);
      setPending(((data || []) as any[]).reduce((s, r) => s + Math.max(Number(r.balance || 0), 0), 0));
    })();
  }, [inmateId]);

  const advance = Number(inmate?.advance_paid || 0);
  const deduction = Number(deductions || 0);
  const net = advance - pending - deduction;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!inmate) return setError("Select an inmate.");
    setBusy(true);
    setError("");

    const { error } = await supabase().from("checkouts").insert({
      inmate_id: inmate.id,
      request_date: requestDate,
      last_day: lastDay,
      pending_rent: pending,
      advance_refund: Math.max(net, 0),
      other_deductions: deduction,
      net_amount: net,
      notes: notes || null,
    });

    setBusy(false);
    if (error) return setError(error.message);
    setDone({ name: inmate.full_name, net });
    // The database trigger marks the inmate vacated and frees the bed.
    setInmateId("");
    setPending(0);
    setNotes("");
  }

  if (loading) return <Spinner />;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold md:text-2xl">Vacating &amp; Check-out</h1>
        <p className="text-sm text-slate-500">
          {branch ? branch.name + " · " : ""}Records are kept after check-out. The bed becomes free automatically.
        </p>
      </div>

      <ErrorText>{error}</ErrorText>

      {done && (
        <div className="rounded-lg bg-brand-50 p-4 text-sm text-brand-800">
          <p className="font-semibold">{done.name} checked out.</p>
          <p>{done.net >= 0 ? `Refund to pay: ${inr(done.net)}` : `Amount to collect: ${inr(Math.abs(done.net))}`}</p>
          <Link href="/rooms" className="btn-primary mt-3">See free beds</Link>
        </div>
      )}

      {inmates.length === 0 ? (
        <Empty text="No active inmates." />
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <Card title="Who is leaving?">
            <Field label="Inmate" required>
              <select className="field" value={inmateId} onChange={(e) => setInmateId(e.target.value)} required>
                <option value="">Select inmate</option>
                {inmates.map((i) => (
                  <option key={i.id} value={i.id}>{i.full_name} · {i.mobile}</option>
                ))}
              </select>
            </Field>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Field label="Request date">
                <input className="field" type="date" value={requestDate} onChange={(e) => setRequestDate(e.target.value)} />
              </Field>
              <Field label="Last occupied day" required>
                <input className="field" type="date" value={lastDay} onChange={(e) => setLastDay(e.target.value)} required />
              </Field>
            </div>
          </Card>

          {inmate && (
            <>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <Stat label="Pending rent" value={inr(pending)} tone="bad" />
                <Stat label="Advance paid" value={inr(advance)} />
                <Stat label="Deductions" value={inr(deduction)} />
                <Stat
                  label={net >= 0 ? "Refund to inmate" : "To collect"}
                  value={inr(Math.abs(net))}
                  tone={net >= 0 ? "good" : "warn"}
                />
              </div>

              <Card title="Settlement">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Repair or other deductions (₹)">
                    <input className="field" inputMode="numeric" value={deductions} onChange={(e) => setDeductions(e.target.value.replace(/\D/g, ""))} />
                  </Field>
                  <Field label="Notes">
                    <input className="field" value={notes} onChange={(e) => setNotes(e.target.value)} />
                  </Field>
                </div>
                <p className="mt-3 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
                  Refund = advance − pending rent − deductions. Pending rent stays in the books.
                  This cannot be undone in the app. Contact the owner if you made a mistake.
                </p>
                <button className="btn-primary mt-3 w-full" disabled={busy}>
                  {busy ? "Saving…" : "Confirm check-out"}
                </button>
              </Card>
            </>
          )}
        </form>
      )}
    </div>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<Spinner />}>
      <CheckoutForm />
    </Suspense>
  );
}
