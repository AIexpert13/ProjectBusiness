import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

async function getAdmin(request: Request) {
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const allowed = (process.env.ADMIN_EMAILS || "").split(",").map(v => v.trim().toLowerCase()).filter(Boolean);
  if (!raw || !anon || !service || !allowed.length) throw new Error("Admin access is not configured.");
  const url = new URL(raw);
  url.pathname = url.pathname.replace(/(?:\/rest\/v1)+\/?$/, "").replace(/\/+$/, "");
  const base = url.toString().replace(/\/$/, "");
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return { response: NextResponse.json({ error: "Please sign in." }, { status: 401 }) };
  const verifier = createClient(base, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await verifier.auth.getUser(token);
  if (error || !data.user?.email || !allowed.includes(data.user.email.toLowerCase())) return { response: NextResponse.json({ error: "You are not authorised." }, { status: 403 }) };
  return { db: createClient(base, service, { auth: { persistSession: false, autoRefreshToken: false } }) };
}

export async function GET(request: Request) {
  try {
    const access = await getAdmin(request);
    if ("response" in access) return access.response;
    const [suppliers, terms, entries, invoices] = await Promise.all([
      access.db.from("suppliers").select("id,company_name,email,status").order("company_name"),
      access.db.from("supplier_commercial_terms").select("supplier_id,monthly_fee,qualified_lead_fee,currency,billing_start_date,billing_status"),
      access.db.from("supplier_revenue_entries").select("id,supplier_id,entry_type,description,amount,currency,period_start,period_end,entry_status,created_at,invoice_id").neq("entry_status", "void").order("created_at", { ascending: true }),
      access.db.from("supplier_invoices").select("id,supplier_id,invoice_number,invoice_date,due_date,total,amount_paid,balance_due,status,supplier_invoice_payments(id,amount,payment_date,payment_method,payment_reference)").neq("status", "void").order("invoice_date", { ascending: true })
    ]);
    const failure = [suppliers, terms, entries, invoices].find(x => x.error);
    if (failure?.error) {
      console.error("Supplier statements load failed", failure.error);
      return NextResponse.json({ error: "Could not load supplier statements. Check the supplier billing and invoicing tables." }, { status: 500 });
    }
    return NextResponse.json({
      suppliers: suppliers.data || [],
      terms: terms.data || [],
      entries: entries.data || [],
      invoices: invoices.data || []
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Supplier statements access failed", error);
    return NextResponse.json({ error: "Could not load supplier statements." }, { status: 503 });
  }
}
