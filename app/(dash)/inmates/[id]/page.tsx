"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { signedUrl } from "@/lib/data";
import { useAuth } from "@/components/auth";
import { Badge, Card, Empty, ErrorText, Spinner, TableWrap } from "@/components/ui";
import { dateLabel, inr, monthLabel, sixDigitPin, waLink } from "@/lib/format";
import type { Inmate, InvoiceBalance, Payment, Room } from "@/lib/types";

export default function InmateDetail() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const { can } = useAuth();

  const [inmate, setInmate] = useState<Inmate | null>(null);
  const [room, setRoom] = useState<Room | null>(null);
  const [invoices, setInvoices] = useState<InvoiceBalance[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [photo, setPhoto] = useState<string | null>(null);
  const [idFile, setIdFile] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [pinBusy, setPinBusy] = useState(false);
  const [pinMsg, setPinMsg] = useState("");
  const [pinErr, setPinErr] = useState("");

  async function makePin() {
    if (!inmate) return;
    setPinBusy(true);
    setPinMsg("");
    setPinErr("");
    const pin = sixDigitPin();
    const { error } = await supabase().from("inmates").update({ portal_pin: pin }).eq("id", inmate.id);
    setPinBusy(false);
    if (error) {
      if (/portal_pin|schema cache|column/i.test(error.message)) {
        return setPinErr("Run files/subbranches-and-inmate-portal.sql in the Supabase SQL Editor first.");
      }
      return setPinErr(error.message);
    }
    setInmate({ ...inmate, portal_pin: pin });
    setPinMsg("New PIN saved. Give the mobile number and PIN to the inmate.");
  }

  useEffect(() => {
    (async () => {
      const db = supabase();
      const { data } = await db.from("inmates").select("*").eq("id", id).maybeSingle();
      const m = data as Inmate | null;
      setInmate(m);
      if (m) {
        const [{ data: r }, { data: inv }, { data: pay }] = await Promise.all([
          m.room_id ? db.from("rooms").select("*").eq("id", m.room_id).maybeSingle() : Promise.resolve({ data: null }),
          db.from("v_invoice_balance").select("*").eq("inmate_id", id).order("period_month", { ascending: false }),
          db.from("payments").select("*").eq("inmate_id", id).order("paid_on", { ascending: false }),
        ]);
        setRoom((r as Room) || null);
        setInvoices((inv || []) as InvoiceBalance[]);
        setPayments((pay || []) as Payment[]);
        setPhoto(await signedUrl("inmate-photos", m.photo_url));
        setIdFile(await signedUrl("id-proofs", m.id_proof_url));
      }
      setLoading(false);
    })();
  }, [id]);

  if (loading) return <Spinner />;
  if (!inmate) return <Empty text="Inmate not found." />;

  const balance = invoices.reduce((s, i) => s + Number(i.pending_amount || 0), 0);
  const dueBills = invoices.filter((i) => Number(i.pending_amount || 0) > 0);
  const reminderText =
    `Hello ${inmate.full_name}, this is a rent reminder from Sai Rama Men's PG. ` +
    `Pending rent: ${inr(balance)}` +
    (dueBills.length
      ? ` (${dueBills
          .map((i) => `${monthLabel(i.period_month)}: ${inr(i.pending_amount)}, due ${dateLabel(i.due_date)}`)
          .join("; ")})`
      : "") +
    `. Kindly pay at the office. Thank you.`;
  const row = (label: string, value: string | null | undefined) => (
    <div>
      <p className="text-xs uppercase tracking-wide text-slate-500">{label}</p>
      <p className="text-sm text-slate-800">{value || "—"}</p>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo} alt={inmate.full_name} className="h-16 w-16 rounded-xl object-cover" />
          ) : (
            <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-brand-100 text-xl font-bold text-brand-700">
              {inmate.full_name.charAt(0)}
            </div>
          )}
          <div>
            <h1 className="text-xl font-bold">{inmate.full_name}</h1>
            <p className="text-sm text-slate-500">
              {inmate.code || "—"} · {inmate.mobile}
            </p>
            <div className="mt-1 flex gap-2">
              <Badge tone={inmate.status === "active" ? "green" : "grey"}>
                {inmate.status === "active" ? "Active" : "Vacated"}
              </Badge>
              {balance > 0 && <Badge tone="red">Due {inr(balance)}</Badge>}
            </div>
          </div>
        </div>
        <div className="flex gap-2">
          <Link href="/inmates" className="btn-ghost">Back</Link>
          {balance > 0 && (
            <a
              href={waLink(inmate.mobile, reminderText)}
              target="_blank"
              rel="noreferrer"
              className="btn-ghost"
              title="Open WhatsApp with a ready rent reminder message"
            >
              Send rent reminder
            </a>
          )}
          {can(["owner", "manager"]) && (
            <Link href={`/inmates/new?id=${inmate.id}`} className="btn-ghost">Edit</Link>
          )}
          {can(["owner", "manager"]) && inmate.status === "active" && (
            <Link href={`/vacating?inmate=${inmate.id}`} className="btn-primary">Check-out</Link>
          )}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card><p className="text-xs text-slate-500">Room / Bed</p><p className="text-lg font-semibold">{room?.room_number || "—"}</p></Card>
        <Card><p className="text-xs text-slate-500">Monthly rent</p><p className="text-lg font-semibold">{inr(inmate.monthly_rent)}</p></Card>
        <Card><p className="text-xs text-slate-500">Advance paid</p><p className="text-lg font-semibold">{inr(inmate.advance_paid)}</p></Card>
        <Card><p className="text-xs text-slate-500">Pending rent</p><p className={"text-lg font-semibold " + (balance > 0 ? "text-red-600" : "text-brand-700")}>{inr(balance)}</p></Card>
      </div>

      <Card title="Details">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {row("Father's name", inmate.father_name)}
          {row("Company / College", inmate.company_name)}
          {row("Employee / Student ID", inmate.employee_id)}
          {row("ID proof", inmate.id_proof_type ? `${inmate.id_proof_type} · ${inmate.id_proof_number || ""}` : null)}
          {row("Emergency contact", inmate.emergency_name ? `${inmate.emergency_name} · ${inmate.emergency_mobile || ""}` : null)}
          {row("Vehicle number", inmate.vehicle_number)}
          {row("Alternative mobile", inmate.alt_mobile)}
          {row("Meal preference", inmate.meal_preference)}
          {row("Joining date", dateLabel(inmate.join_date))}
          {row("Vacated on", inmate.vacate_date ? dateLabel(inmate.vacate_date) : null)}
          {row("Permanent address", inmate.permanent_address)}
          {row("Current address", inmate.current_address)}
        </div>
        {idFile && (
          <a href={idFile} target="_blank" rel="noreferrer" className="btn-ghost mt-3">
            Open ID proof file
          </a>
        )}
      </Card>

      {can(["owner", "manager"]) && (
        <Card title="Inmate login">
          <p className="text-sm text-slate-600">
            The inmate can open <Link href="/inmate" className="font-medium text-brand-700 hover:underline">Inmate login</Link>{" "}
            with their mobile number and this 6-digit PIN. They can see only their own room, rent bills and fee receipts.
          </p>
          <div className="mt-3 flex flex-col gap-3 rounded-lg bg-slate-50 p-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs uppercase tracking-wide text-slate-500">Mobile number</p>
              <p className="text-lg font-semibold">{inmate.mobile}</p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-wide text-slate-500">Login PIN</p>
              <p className="text-lg font-bold tracking-widest text-brand-800">
                {inmate.portal_pin || "Not set"}
              </p>
            </div>
            <button className="btn-primary" onClick={makePin} disabled={pinBusy}>
              {pinBusy ? "Saving…" : inmate.portal_pin ? "Make a new PIN" : "Create login PIN"}
            </button>
          </div>
          {pinMsg && <p className="mt-2 rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-800">{pinMsg}</p>}
          {pinErr && <div className="mt-2"><ErrorText>{pinErr}</ErrorText></div>}
        </Card>
      )}

      <Card title="Rent statement">
        {invoices.length === 0 ? (
          <Empty text="No rent bill yet." />
        ) : (
          <TableWrap>
            <thead>
              <tr>
                <th className="th">Month</th>
                <th className="th">Rent</th>
                <th className="th">Carry fwd</th>
                <th className="th">Paid</th>
                <th className="th">Balance</th>
                <th className="th">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {invoices.map((i) => (
                <tr key={i.id}>
                  <td className="td">{monthLabel(i.period_month)}</td>
                  <td className="td">{inr(i.rent_amount)}</td>
                  <td className="td">{inr(i.carry_forward)}</td>
                  <td className="td">{inr(i.amount_paid)}</td>
                  <td className={"td font-semibold " + (i.pending_amount > 0 ? "text-red-600" : "text-brand-700")}>
                    {inr(i.pending_amount)}
                  </td>
                  <td className="td">
                    <Badge tone={i.status === "paid" ? "green" : i.status === "partial" ? "amber" : "red"}>
                      {i.status}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </Card>

      <Card title="Payment history">
        {payments.length === 0 ? (
          <Empty text="No payments recorded." />
        ) : (
          <TableWrap>
            <thead>
              <tr>
                <th className="th">Receipt</th>
                <th className="th">Date</th>
                <th className="th">Amount</th>
                <th className="th">Method</th>
                <th className="th"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {payments.map((p) => (
                <tr key={p.id}>
                  <td className="td">{p.receipt_no || "—"}</td>
                  <td className="td">{dateLabel(p.paid_on)}</td>
                  <td className="td font-semibold">{inr(p.amount)}</td>
                  <td className="td uppercase">{p.method}</td>
                  <td className="td">
                    <Link href={`/payments/receipt/${p.id}`} className="text-brand-700 hover:underline">
                      Receipt
                    </Link>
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
