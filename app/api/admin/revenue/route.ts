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
  const url = getUrl(), anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const allowed = (process.env.ADMIN_EMAILS || "").split(",").map(v => v.trim().toLowerCase()).filter(Boolean);
  if (!anon || !service || !allowed.length) throw new Error("Admin access is not configured.");
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return { response: NextResponse.json({ error: "Please sign in." }, { status: 401 }) };
  const verifier = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await verifier.auth.getUser(token);
  if (error || !data.user?.email || !allowed.includes(data.user.email.toLowerCase())) return { response: NextResponse.json({ error: "You are not authorised." }, { status: 403 }) };
  return { db: createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } }) };
}

export async function GET(request: Request) {
  try {
    const access = await getAdmin(request); if ("response" in access) return access.response;
    const [entries, terms, suppliers] = await Promise.all([
      access.db.from("supplier_revenue_entries").select("id,supplier_id,lead_id,entry_type,description,amount,currency,period_start,period_end,entry_status,created_at,updated_at").order("created_at", { ascending: false }),
      access.db.from("supplier_commercial_terms").select("id,supplier_id,monthly_fee,qualified_lead_fee,currency,billing_start_date,billing_status,billing_notes,updated_at").order("updated_at", { ascending: false }),
      access.db.from("suppliers").select("id,company_name,email,status").order("company_name")
    ]);
    if (entries.error || terms.error || suppliers.error) {
      console.error("Revenue dashboard load failed", { entries: entries.error?.message, terms: terms.error?.message, suppliers: suppliers.error?.message });
      return NextResponse.json({ error: "Could not load revenue data. Check that the hybrid revenue SQL has been run." }, { status: 500 });
    }
    const leadIds = [...new Set((entries.data || []).map((e: any) => e.lead_id).filter(Boolean))];
    let leadLabels: Record<string, string> = {};
    if (leadIds.length) {
      const { data, error } = await access.db.from("leads").select("id,customer_name,service_required").in("id", leadIds);
      if (error) throw error;
      leadLabels = Object.fromEntries((data || []).map((l: any) => [l.id, [l.customer_name, l.service_required].filter(Boolean).join(" · ")]));
    }
    return NextResponse.json({
      entries: (entries.data || []).map((e: any) => ({ ...e, lead_label: e.lead_id ? leadLabels[e.lead_id] || "Lead enquiry" : null })),
      terms: terms.data || [], suppliers: suppliers.data || []
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Revenue dashboard access failed", error);
    return NextResponse.json({ error: "Could not load revenue dashboard." }, { status: 503 });
  }
}

export async function PATCH(request: Request) {
  try {
    const access = await getAdmin(request); if ("response" in access) return access.response;
    const body = await request.json();
    if (body.action === "entry_status") {
      const id = typeof body.id === "string" ? body.id : "";
      const status = typeof body.entry_status === "string" ? body.entry_status : "";
      if (!id || !["pending", "invoiced", "paid", "void"].includes(status)) return NextResponse.json({ error: "Choose a valid revenue status." }, { status: 400 });
      const { data, error } = await access.db.from("supplier_revenue_entries").update({ entry_status: status, updated_at: new Date().toISOString() }).eq("id", id).select("id,entry_status,updated_at").single();
      if (error) throw error;
      return NextResponse.json({ entry: data });
    }
    if (body.action === "commercial_terms") {
      const supplier_id = typeof body.supplier_id === "string" ? body.supplier_id : "";
      const monthly_fee = Number(body.monthly_fee), qualified_lead_fee = Number(body.qualified_lead_fee);
      const billing_status = typeof body.billing_status === "string" ? body.billing_status : "";
      const billing_start_date = typeof body.billing_start_date === "string" && body.billing_start_date ? body.billing_start_date : null;
      const billing_notes = typeof body.billing_notes === "string" ? body.billing_notes.trim().slice(0, 1000) : "";
      if (!supplier_id || !Number.isFinite(monthly_fee) || monthly_fee < 0 || !Number.isFinite(qualified_lead_fee) || qualified_lead_fee < 0 || !["active", "paused", "ended"].includes(billing_status)) {
        return NextResponse.json({ error: "Enter valid non-negative fees and a valid billing status." }, { status: 400 });
      }
      const { data, error } = await access.db.from("supplier_commercial_terms").upsert({
        supplier_id, monthly_fee, qualified_lead_fee, currency: "GBP", billing_start_date, billing_status, billing_notes, updated_at: new Date().toISOString()
      }, { onConflict: "supplier_id" }).select().single();
      if (error) throw error;
      return NextResponse.json({ terms: data });
    }
    return NextResponse.json({ error: "Unknown revenue action." }, { status: 400 });
  } catch (error) {
    console.error("Revenue update failed", error);
    return NextResponse.json({ error: "Could not save the revenue update." }, { status: 500 });
  }
}
