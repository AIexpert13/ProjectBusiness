import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

async function getSupplier(request: Request) {
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!raw || !anon || !service) throw new Error("Supplier portal is not configured.");
  const url = new URL(raw);
  url.pathname = url.pathname.replace(/(?:\/rest\/v1)+\/?$/, "").replace(/\/+$/, "");
  const base = url.toString().replace(/\/$/, "");
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return { response: NextResponse.json({ error: "Please sign in." }, { status: 401 }) };
  const auth = createClient(base, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await auth.auth.getUser(token);
  if (error || !data.user?.email) return { response: NextResponse.json({ error: "Your session is invalid. Please sign in again." }, { status: 401 }) };
  const db = createClient(base, service, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: supplier, error: supplierError } = await db.from("suppliers").select("id,company_name,contact_name,email,phone,website_url,status,services,locations").ilike("email", data.user.email).maybeSingle();
  if (supplierError) throw supplierError;
  if (!supplier || supplier.status !== "active") return { response: NextResponse.json({ error: "Your supplier account is not active. Please contact IntentHarbour." }, { status: 403 }) };
  return { db, supplier };
}

export async function GET(request: Request) {
  try {
    const access = await getSupplier(request);
    if ("response" in access) return access.response;
    const { db, supplier } = access;
    const [terms, entries, invoices] = await Promise.all([
      db.from("supplier_commercial_terms").select("monthly_fee,qualified_lead_fee,currency,billing_start_date,billing_status,billing_notes").eq("supplier_id", supplier.id).maybeSingle(),
      db.from("supplier_revenue_entries").select("id,entry_type,description,amount,currency,period_start,period_end,entry_status,created_at,invoice_id").eq("supplier_id", supplier.id).neq("entry_status", "void").order("created_at", { ascending: false }),
      db.from("supplier_invoices").select("id,invoice_number,invoice_date,due_date,subtotal,total,amount_paid,balance_due,status,notes,issued_at,paid_at,supplier_invoice_items(id,description,quantity,unit_amount,line_total),supplier_invoice_payments(id,amount,payment_date,payment_method,payment_reference,notes),supplier_invoice_reminder_logs(id,status,attempted_at,sent_at,error_message)").eq("supplier_id", supplier.id).neq("status", "void").order("invoice_date", { ascending: false })
    ]);
    const failed = [terms, entries, invoices].find(x => x.error);
    if (failed?.error) {
      console.error("Supplier account data failed", failed.error.message);
      return NextResponse.json({ error: "Could not load your billing account. Please contact IntentHarbour." }, { status: 500 });
    }
    return NextResponse.json({
      supplier: {
        company_name: supplier.company_name, contact_name: supplier.contact_name,
        email: supplier.email, phone: supplier.phone, website_url: supplier.website_url,
        services: supplier.services, locations: supplier.locations
      },
      terms: terms.data,
      entries: entries.data || [],
      invoices: invoices.data || []
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Supplier account load failed", error);
    return NextResponse.json({ error: "Could not load your supplier account." }, { status: 503 });
  }
}

export async function PATCH(request: Request) {
  try {
    const access = await getSupplier(request);
    if ("response" in access) return access.response;
    const { db, supplier } = access;
    const body = await request.json();
    const contact_name = typeof body.contact_name === "string" ? body.contact_name.trim().slice(0, 120) : "";
    const phone = typeof body.phone === "string" ? body.phone.trim().slice(0, 40) : "";
    const website_url = typeof body.website_url === "string" ? body.website_url.trim().slice(0, 300) : "";
    if (!contact_name) return NextResponse.json({ error: "Enter a contact name." }, { status: 400 });
    if (website_url && !/^https?:\/\//i.test(website_url)) return NextResponse.json({ error: "Website address must start with https:// or http://." }, { status: 400 });
    const { error } = await db.from("suppliers").update({
      contact_name, phone: phone || null, website_url: website_url || null, updated_at: new Date().toISOString()
    }).eq("id", supplier.id);
    if (error) throw error;
    return NextResponse.json({ message: "Business contact details updated." });
  } catch (error) {
    console.error("Supplier profile update failed", error);
    return NextResponse.json({ error: "Could not update your business details." }, { status: 500 });
  }
}
