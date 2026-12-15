"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { uploadFile } from "@/lib/data";
import { useBranch } from "@/components/branch";
import { Card, ErrorText, Field, Spinner } from "@/components/ui";
import { inr, today } from "@/lib/format";
import type { Bed, Room } from "@/lib/types";

interface Form {
  full_name: string;
  mobile: string;
  alt_mobile: string;
  father_name: string;
  permanent_address: string;
  current_address: string;
  company_name: string;
  employee_id: string;
  id_proof_type: string;
  id_proof_number: string;
  emergency_name: string;
  emergency_mobile: string;
  vehicle_number: string;
  meal_preference: string;
  join_date: string;
  room_id: string;
  bed_id: string;
  sharing_capacity: string;
  monthly_rent: string;
  advance_amount: string;
  advance_paid: string;
  due_day: string;
  notes: string;
}

const blank: Form = {
  full_name: "",
  mobile: "",
  alt_mobile: "",
  father_name: "",
  permanent_address: "",
  current_address: "",
  company_name: "",
  employee_id: "",
  id_proof_type: "aadhaar",
  id_proof_number: "",
  emergency_name: "",
  emergency_mobile: "",
  vehicle_number: "",
  meal_preference: "veg",
  join_date: today(),
  room_id: "",
  bed_id: "",
  sharing_capacity: "",
  monthly_rent: "",
  advance_amount: "1000",
  advance_paid: "0",
  due_day: "5",
  notes: "",
};

function InmateForm() {
  const params = useSearchParams();
  const router = useRouter();
  const { branchId, branch } = useBranch();
  const editId = params.get("id");

  const [f, setF] = useState<Form>(blank);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [beds, setBeds] = useState<Bed[]>([]);
  const [photo, setPhoto] = useState<File | null>(null);
  const [idFile, setIdFile] = useState<File | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [idUrl, setIdUrl] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!branchId) return;
    (async () => {
      const db = supabase();
      const [{ data: r }, { data: b }] = await Promise.all([
        db.from("rooms").select("*").eq("branch_id", branchId).eq("is_active", true).order("room_number"),
        db.from("beds").select("*"),
      ]);
      setRooms((r || []) as Room[]);
      setBeds((b || []) as Bed[]);

      if (editId) {
        const { data } = await db.from("inmates").select("*").eq("id", editId).maybeSingle();
        if (data) {
          const d: any = data;
          setF({
            ...blank,
            ...Object.fromEntries(
              Object.keys(blank).map((k) => [k, d[k] === null || d[k] === undefined ? blank[k as keyof Form] : String(d[k])]),
            ),
            // eslint-disable-next-line
          } as Form);
          setPhotoUrl(d.photo_url);
          setIdUrl(d.id_proof_url);
        }
      } else {
        const bedId = params.get("bed");
        const roomId = params.get("room");
        if (bedId) setF((p) => ({ ...p, bed_id: bedId }));
        if (roomId) setF((p) => ({ ...p, room_id: roomId }));
      }
      setReady(true);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editId, branchId]);

  const room = rooms.find((r) => r.id === f.room_id);
  const freeBeds = beds.filter((b) => b.room_id === f.room_id && (b.status === "available" || b.id === f.bed_id));

  function pickRoom(roomId: string) {
    const r = rooms.find((x) => x.id === roomId);
    setF((p) => ({
      ...p,
      room_id: roomId,
      bed_id: "",
      sharing_capacity: r ? String(r.sharing_capacity) : p.sharing_capacity,
      monthly_rent: r ? String(r.monthly_rent) : p.monthly_rent,
    }));
  }

  function set<K extends keyof Form>(key: K, value: string) {
    setF((p) => ({ ...p, [key]: value }));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);

    if (!/^\d{10}$/.test(f.mobile)) {
      setBusy(false);
      return setError("Mobile number must be 10 digits.");
    }
    if (f.id_proof_number && !/^\d{12}$/.test(f.id_proof_number) && f.id_proof_type === "aadhaar") {
      setBusy(false);
      return setError("Aadhaar number must be 12 digits.");
    }

    let newPhoto = photoUrl;
    let newId = idUrl;
    if (photo) newPhoto = await uploadFile("inmate-photos", photo, "inmate");
    if (idFile) newId = await uploadFile("id-proofs", idFile, "id");

    const bedRow = beds.find((b) => b.id === f.bed_id);
    const payload = {
      full_name: f.full_name.trim(),
      mobile: f.mobile.trim(),
      alt_mobile: f.alt_mobile || null,
      father_name: f.father_name || null,
      permanent_address: f.permanent_address || null,
      current_address: f.current_address || null,
      company_name: f.company_name || null,
      employee_id: f.employee_id || null,
      id_proof_type: f.id_proof_type || null,
      id_proof_number: f.id_proof_number || null,
      id_proof_url: newId,
      photo_url: newPhoto,
      emergency_name: f.emergency_name || null,
      emergency_mobile: f.emergency_mobile || null,
      vehicle_number: f.vehicle_number || null,
      meal_preference: f.meal_preference || "veg",
      room_id: f.room_id || null,
      bed_id: bedRow?.id || null,
      sharing_capacity: f.sharing_capacity ? Number(f.sharing_capacity) : room?.sharing_capacity || null,
      monthly_rent: Number(f.monthly_rent || 0),
      advance_amount: Number(f.advance_amount || 0),
      advance_paid: Number(f.advance_paid || 0),
      join_date: f.join_date,
      due_day: Number(f.due_day || 5),
      notes: f.notes || null,
    };

    const db = supabase();
    if (editId) {
      const { error } = await db.from("inmates").update(payload).eq("id", editId);
      setBusy(false);
      if (error) return setError(error.message);
      router.push(`/inmates/${editId}`);
      return;
    }

    const { count } = await db.from("inmates").select("id", { count: "exact", head: true });
    const code = `SRPG-${new Date().getFullYear()}-${String((count || 0) + 1).padStart(4, "0")}`;

    const { data, error } = await db
      .from("inmates")
      .insert({ ...payload, branch_id: branchId, code, status: "active" })
      .select("id")
      .single();
    setBusy(false);
    if (error) return setError(error.message);
    router.push(`/inmates/${data.id}`);
  }

  if (!ready) return <Spinner />;

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold md:text-2xl">{editId ? "Edit inmate" : "New admission"}</h1>
          <p className="text-sm text-slate-500">
            {branch ? branch.name + " · " : ""}Fields marked * are required.
          </p>
        </div>
        <Link href="/inmates" className="btn-ghost">Cancel</Link>
      </div>

      <ErrorText>{error}</ErrorText>

      <Card title="Personal details">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Full name" required>
            <input className="field" value={f.full_name} onChange={(e) => set("full_name", e.target.value)} required />
          </Field>
          <Field label="Mobile number" required>
            <input className="field" inputMode="numeric" maxLength={10} value={f.mobile} onChange={(e) => set("mobile", e.target.value.replace(/\D/g, ""))} required />
          </Field>
          <Field label="Alternative mobile">
            <input className="field" inputMode="numeric" maxLength={10} value={f.alt_mobile} onChange={(e) => set("alt_mobile", e.target.value.replace(/\D/g, ""))} />
          </Field>
          <Field label="Father's name">
            <input className="field" value={f.father_name} onChange={(e) => set("father_name", e.target.value)} />
          </Field>
          <Field label="Permanent address">
            <textarea className="field" rows={2} value={f.permanent_address} onChange={(e) => set("permanent_address", e.target.value)} />
          </Field>
          <Field label="Current address">
            <textarea className="field" rows={2} value={f.current_address} onChange={(e) => set("current_address", e.target.value)} />
          </Field>
          <Field label="Company / College">
            <input className="field" value={f.company_name} onChange={(e) => set("company_name", e.target.value)} />
          </Field>
          <Field label="Employee / Student ID">
            <input className="field" value={f.employee_id} onChange={(e) => set("employee_id", e.target.value)} />
          </Field>
          <Field label="Emergency contact name">
            <input className="field" value={f.emergency_name} onChange={(e) => set("emergency_name", e.target.value)} />
          </Field>
          <Field label="Emergency contact mobile">
            <input className="field" inputMode="numeric" maxLength={10} value={f.emergency_mobile} onChange={(e) => set("emergency_mobile", e.target.value.replace(/\D/g, ""))} />
          </Field>
          <Field label="Bike / vehicle number">
            <input className="field" value={f.vehicle_number} onChange={(e) => set("vehicle_number", e.target.value.toUpperCase())} />
          </Field>
          <Field label="Meal preference">
            <select className="field" value={f.meal_preference} onChange={(e) => set("meal_preference", e.target.value)}>
              <option value="veg">Vegetarian</option>
              <option value="non_veg">Non-vegetarian</option>
              <option value="jain">Jain</option>
            </select>
          </Field>
        </div>
      </Card>

      <Card title="ID and documents">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="ID proof type">
            <select className="field" value={f.id_proof_type} onChange={(e) => set("id_proof_type", e.target.value)}>
              <option value="aadhaar">Aadhaar</option>
              <option value="pan">PAN</option>
              <option value="driving_licence">Driving licence</option>
              <option value="other">Other</option>
            </select>
          </Field>
          <Field label="ID proof number">
            <input className="field" value={f.id_proof_number} onChange={(e) => set("id_proof_number", e.target.value.replace(/\s/g, ""))} />
          </Field>
          <Field label="Passport-size photo" hint={photoUrl ? "A photo is already saved. Choose a new one to replace it." : "JPG or PNG"}>
            <input className="field" type="file" accept="image/*" onChange={(e) => setPhoto(e.target.files?.[0] || null)} />
          </Field>
          <Field label="ID proof file" hint={idUrl ? "A file is already saved." : "PDF or image"}>
            <input className="field" type="file" accept="image/*,application/pdf" onChange={(e) => setIdFile(e.target.files?.[0] || null)} />
          </Field>
        </div>
      </Card>

      <Card title="Stay and rent">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Room" required>
            <select className="field" value={f.room_id} onChange={(e) => pickRoom(e.target.value)} required>
              <option value="">Select room</option>
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  Room {r.room_number} · {r.sharing_capacity} sharing · {inr(r.monthly_rent)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Bed" required>
            <select className="field" value={f.bed_id} onChange={(e) => set("bed_id", e.target.value)} required>
              <option value="">Select bed</option>
              {freeBeds.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.bed_number} {b.status === "available" ? "(free)" : "(current)"}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Sharing type">
            <select className="field" value={f.sharing_capacity} onChange={(e) => set("sharing_capacity", e.target.value)}>
              <option value="">Select</option>
              <option value="2">2 sharing</option>
              <option value="3">3 sharing</option>
              <option value="4">4 sharing</option>
              <option value="5">5 sharing</option>
            </select>
          </Field>
          <Field label="Monthly rent (₹)" required>
            <input className="field" inputMode="numeric" value={f.monthly_rent} onChange={(e) => set("monthly_rent", e.target.value.replace(/\D/g, ""))} required />
          </Field>
          <Field label="Advance amount (₹)">
            <input className="field" inputMode="numeric" value={f.advance_amount} onChange={(e) => set("advance_amount", e.target.value.replace(/\D/g, ""))} />
          </Field>
          <Field label="Advance paid (₹)">
            <input className="field" inputMode="numeric" value={f.advance_paid} onChange={(e) => set("advance_paid", e.target.value.replace(/\D/g, ""))} />
          </Field>
          <Field label="Joining date" required>
            <input className="field" type="date" value={f.join_date} onChange={(e) => set("join_date", e.target.value)} required />
          </Field>
          <Field label="Payment due day" hint="Day of each month">
            <input className="field" type="number" min={1} max={28} value={f.due_day} onChange={(e) => set("due_day", e.target.value)} />
          </Field>
          <Field label="Notes">
            <textarea className="field sm:col-span-2" rows={2} value={f.notes} onChange={(e) => set("notes", e.target.value)} />
          </Field>
        </div>
      </Card>

      <div className="flex gap-2">
        <button className="btn-primary flex-1" disabled={busy}>
          {busy ? "Saving…" : editId ? "Save changes" : "Complete admission"}
        </button>
        <Link href="/inmates" className="btn-ghost">Cancel</Link>
      </div>
    </form>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<Spinner />}>
      <InmateForm />
    </Suspense>
  );
}
