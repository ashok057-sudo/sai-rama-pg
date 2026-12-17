export type Role = "owner" | "manager" | "accountant" | "staff";
export type BedStatus = "available" | "occupied" | "reserved" | "maintenance";
export type InvoiceStatus = "pending" | "partial" | "paid";
export type PayMethod = "cash" | "upi" | "bank" | "other";
export type ComplaintStatus = "new" | "in_progress" | "completed";
export type Meal = "breakfast" | "lunch" | "dinner";

export interface Profile {
  id: string;
  full_name: string;
  phone: string | null;
  role: Role;
  is_active: boolean;
}

export interface Branch {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
  is_active: boolean;
  parent_id?: string | null;
}

export interface Room {
  id: string;
  branch_id: string;
  room_number: string;
  floor: number;
  sharing_capacity: number;
  monthly_rent: number;
  is_active: boolean;
}

export interface Bed {
  id: string;
  room_id: string;
  bed_number: string;
  status: BedStatus;
  current_inmate_id: string | null;
}

export interface Inmate {
  id: string;
  branch_id: string;
  code: string | null;
  full_name: string;
  mobile: string;
  alt_mobile: string | null;
  father_name: string | null;
  permanent_address: string | null;
  current_address: string | null;
  company_name: string | null;
  employee_id: string | null;
  id_proof_type: string | null;
  id_proof_number: string | null;
  id_proof_url: string | null;
  photo_url: string | null;
  emergency_name: string | null;
  emergency_mobile: string | null;
  vehicle_number: string | null;
  meal_preference: string | null;
  room_id: string | null;
  bed_id: string | null;
  sharing_capacity: number | null;
  monthly_rent: number;
  advance_amount: number;
  advance_paid: number;
  join_date: string;
  due_day: number;
  status: "active" | "vacated";
  vacate_date: string | null;
  notes: string | null;
  portal_pin?: string | null;
}

export interface InvoiceBalance {
  id: string;
  inmate_id: string;
  period_month: string;
  due_date: string;
  rent_amount: number;
  carry_forward: number;
  amount_paid: number;
  status: InvoiceStatus;
  balance: number;
  pending_amount: number;
  is_overdue: boolean;
  full_name: string;
  mobile: string;
  room_number: string | null;
}

export interface Payment {
  id: string;
  invoice_id: string | null;
  inmate_id: string;
  amount: number;
  method: PayMethod;
  paid_on: string;
  reference: string | null;
  receipt_no: string | null;
  notes: string | null;
}

export interface Expense {
  id: string;
  branch_id: string;
  expense_date: string;
  category: string;
  description: string | null;
  amount: number;
  method: PayMethod;
  vendor_name: string | null;
  bill_url: string | null;
}

export interface Complaint {
  id: string;
  branch_id: string;
  inmate_id?: string | null;
  category: string;
  description: string;
  status: ComplaintStatus;
  assigned_to: string | null;
  resolved_on: string | null;
  resolution: string | null;
  room_id: string | null;
  created_at: string;
}

export interface BedSummary {
  total_rooms: number;
  total_beds: number;
  occupied_beds: number;
  available_beds: number;
  reserved_beds: number;
  maintenance_beds: number;
  active_inmates: number;
}

export interface MonthFinance {
  month: string;
  rent_collected: number;
  other_income: number;
  total_income: number;
  total_expenses: number;
  pending_rent: number;
}

export const ROLE_LABEL: Record<Role, string> = {
  owner: "Owner",
  manager: "Manager",
  accountant: "Accountant",
  staff: "Staff",
};

export const CATEGORY_LABEL: Record<string, string> = {
  grocery: "Grocery",
  vegetables: "Vegetables",
  milk: "Milk",
  electricity: "Electricity",
  water_tanker: "Water Tanker",
  gas: "Gas",
  staff_salary: "Staff Salary",
  maintenance: "Maintenance",
  repairs: "Repairs",
  cleaning: "Cleaning",
  other: "Other",
};

export const COMPLAINT_LABEL: Record<string, string> = {
  bathroom: "Bathroom",
  water: "Water",
  electricity: "Electricity",
  wifi: "Wi-Fi",
  cleaning: "Cleaning",
  room_maintenance: "Room Maintenance",
  food: "Food",
  other: "Other",
};
