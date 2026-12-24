import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

function getUrl() {
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!raw) throw new Error("Supabase URL is not configured.");
  const url = new URL(raw);
  url.pathname = url.pathname.replace(/(?:\/rest\/v1)+\/?$/, "").replace(/\/+$/, "");
  return url.toString().replace(/\/$/, "");
}

async function getAdmin(request: Request) {
  const url = getUrl();
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const allowed = (process.env.ADMIN_EMAILS || "").split(",").map(v => v.trim().toLowerCase()).filter(Boolean);
  if (!anon || !service || !allowed.length) throw new Error("Admin access is not configured.");
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return { response: NextResponse.json({ error: "Please sign in." }, { status: 401 }) };
  const verifier = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await verifier.auth.getUser(token);
  if (error || !data.user?.email || !allowed.includes(data.user.email.toLowerCase())) {
    return { response: NextResponse.json({ error: "You are not authorised." }, { status: 403 }) };
  }
  return { db: createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } }) };
}

export async function GET(request: Request) {
  try {
    const access = await getAdmin(request);
    if ("response" in access) return access.response;
    const [invoices, suppliers, pending] = await Promise.all([
      access.db.from("supplier_invoices").select("*,supplier_invoice_items(*),supplier_invoice_email_logs(*),supplier_invoice_payments(*),supplier_invoice_reminder_logs(*)").order("created_at", { ascending: false }),
      access.db.from("suppliers").select("id,company_name,email").order("company_name"),
      access.db.from("supplier_revenue_entries").select("id,supplier_id,description,amount,currency,created_at").eq("entry_status", "pending").is("invoice_id", null).order("created_at", { ascending: true })
    ]);
    if (invoices.error || suppliers.error || pending.error) {
      console.error("Invoice dashboard load failed", { invoices: invoices.error?.message, suppliers: suppliers.error?.message, pending: pending.error?.message });
      return NextResponse.json({ error: "Could not load invoices. Check that the supplier invoicing SQL has been run." }, { status: 500 });
    }
    return NextResponse.json({ invoices: invoices.data || [], suppliers: suppliers.data || [], pending_entries: pending.data || [] }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Invoice dashboard access failed", error);
    return NextResponse.json({ error: "Could not load supplier invoices." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  try {
    const access = await getAdmin(request);
    if ("response" in access) return access.response;
    const body = await request.json();
    if (body.action === "record_payment") {
      const invoice_id = typeof body.invoice_id === "string" ? body.invoice_id : "";
      const amount = Number(body.amount);
      const payment_date = typeof body.payment_date === "string" ? body.payment_date : "";
      const payment_method = typeof body.payment_method === "string" ? body.payment_method : "bank_transfer";
      const payment_reference = typeof body.payment_reference === "string" ? body.payment_reference : "";
      const notes = typeof body.notes === "string" ? body.notes : "";
      if (!invoice_id || !Number.isFinite(amount) || amount <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(payment_date)) {
        return NextResponse.json({ error: "Enter a valid payment amount and payment date." }, { status: 400 });
      }
      const { data, error } = await access.db.rpc("record_supplier_invoice_payment", {
        p_invoice_id: invoice_id,
        p_amount: amount,
        p_payment_date: payment_date,
        p_payment_method: payment_method,
        p_payment_reference: payment_reference,
        p_notes: notes,
        p_recorded_by: "IntentHarbour admin"
      });
      if (error) {
        console.error("Invoice payment recording failed", error);
        return NextResponse.json({ error: error.message || "Could not record payment." }, { status: 400 });
      }
      return NextResponse.json({ payment: data, message: "Payment recorded successfully." });
    }
    const supplier_id = typeof body.supplier_id === "string" ? body.supplier_id : "";
    const due_date = typeof body.due_date === "string" ? body.due_date : "";
    if (!supplier_id || !/^\d{4}-\d{2}-\d{2}$/.test(due_date)) {
      return NextResponse.json({ error: "Choose a supplier and a valid invoice due date." }, { status: 400 });
    }
    const { data, error } = await access.db.rpc("create_supplier_invoice", { p_supplier_id: supplier_id, p_due_date: due_date });
    if (error) {
      console.error("Invoice creation failed", error);
      return NextResponse.json({ error: error.message || "Could not create invoice." }, { status: 400 });
    }
    return NextResponse.json({ invoice_id: data, message: "Draft invoice created." });
  } catch (error) {
    console.error("Invoice creation request failed", error);
    return NextResponse.json({ error: "Could not create supplier invoice." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const access = await getAdmin(request);
    if ("response" in access) return access.response;
    const body = await request.json();
    const id = typeof body.id === "string" ? body.id : "";
    const status = typeof body.status === "string" ? body.status : "";
    if (!id || !["issued", "paid", "overdue", "void"].includes(status)) {
      return NextResponse.json({ error: "Choose a valid next invoice status." }, { status: 400 });
    }

    const { data: current, error: readError } = await access.db
      .from("supplier_invoices")
      .select("id,invoice_number,status")
      .eq("id", id)
      .single();
    if (readError || !current) return NextResponse.json({ error: "Invoice not found." }, { status: 404 });

    const allowed: Record<string, string[]> = {
      draft: ["issued", "void"],
      issued: ["paid", "overdue"],
      overdue: ["paid"],
      paid: [],
      void: []
    };
    if (current.status === status) return NextResponse.json({ invoice: current });
    if (!(allowed[current.status] || []).includes(status)) {
      return NextResponse.json({
        error: `Invoice ${current.invoice_number} cannot move from ${current.status} to ${status}. Invoice statuses cannot be moved backwards.`
      }, { status: 409 });
    }

    const now = new Date().toISOString();
    if (status === "issued" || status === "paid") {
      const entryStatus = status === "issued" ? "invoiced" : "paid";
      const { error: entryError } = await access.db
        .from("supplier_revenue_entries")
        .update({ entry_status: entryStatus, updated_at: now })
        .eq("invoice_id", id)
        .neq("entry_status", "void");
      if (entryError) throw entryError;
    } else if (status === "void") {
      const { error: entryError } = await access.db
        .from("supplier_revenue_entries")
        .update({ invoice_id: null, entry_status: "pending", updated_at: now })
        .eq("invoice_id", id);
      if (entryError) throw entryError;
    }

    const updates: Record<string, any> = { status, updated_at: now };
    if (status === "issued") updates.issued_at = now;
    if (status === "paid") updates.paid_at = now;
    const { data, error } = await access.db
      .from("supplier_invoices")
      .update(updates)
      .eq("id", id)
      .eq("status", current.status)
      .select("id,status,issued_at,paid_at,updated_at")
      .single();
    if (error) throw error;
    return NextResponse.json({ invoice: data });
  } catch (error) {
    console.error("Invoice status update failed", error);
    return NextResponse.json({ error: "Could not update invoice status." }, { status: 500 });
  }
}
