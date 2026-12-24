import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";
const statuses = ["new", "reviewing", "contacted", "qualified", "assigned", "sent_to_supplier", "converted", "won", "rejected", "duplicate", "lost"];
function getUrl() {
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!raw) throw new Error("Supabase URL is not configured");
  const url = new URL(raw);
  url.pathname = url.pathname.replace(/(?:\/rest\/v1)+\/?$/, "").replace(/\/+$/, "");
  return url.toString().replace(/\/$/, "");
}
async function getAdmin(request: Request) {
  const url = getUrl(), anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const allowed = (process.env.ADMIN_EMAILS || "").split(",").map(v => v.trim().toLowerCase()).filter(Boolean);
  if (!anonKey || !serviceKey || !allowed.length) throw new Error("Admin access is not configured");
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return { response: NextResponse.json({ error: "Please sign in." }, { status: 401 }) };
  const verifier = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await verifier.auth.getUser(token);
  if (error || !data.user?.email || !allowed.includes(data.user.email.toLowerCase())) return { response: NextResponse.json({ error: "You are not authorised." }, { status: 403 }) };
  return { db: createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } }) };
}
const fields = "id,website_id,customer_name,business_name,email,phone,service_required,location,message,source,status,supplier_name,supplier_id,estimated_value,consent_to_share,created_at,updated_at";
export async function GET(request: Request) {
  try {
    const access = await getAdmin(request); if ("response" in access) return access.response;
    const { data, error } = await access.db.from("leads").select(fields).order("created_at", { ascending: false });
    if (error) { console.error("Lead load failed", { code: error.code, message: error.message }); return NextResponse.json({ error: "Could not load leads. Check that the leads SQL setup has been run." }, { status: 500 }); }
    const leadIds = (data || []).map((lead: { id: string }) => lead.id);
    let trackingByLead: Record<string, { status: string; supplier_note: string | null; updated_at: string }> = {};
    if (leadIds.length) {
      const { data: tracking, error: trackingError } = await access.db
        .from("supplier_lead_tracking")
        .select("lead_id,status,supplier_note,updated_at")
        .in("lead_id", leadIds);
      if (trackingError) {
        console.error("Supplier progress load failed", { code: trackingError.code, message: trackingError.message });
        return NextResponse.json({ error: "Could not load supplier progress. Check the supplier lead tracking setup." }, { status: 500 });
      }
      trackingByLead = Object.fromEntries((tracking || []).map((item: { lead_id: string; status: string; supplier_note: string | null; updated_at: string }) => [item.lead_id, { status: item.status, supplier_note: item.supplier_note, updated_at: item.updated_at }]));
    }
    let revenueByLead: Record<string, { amount: number; currency: string; entry_status: string; created_at: string }> = {};
    if (leadIds.length) {
      const { data: revenue, error: revenueError } = await access.db
        .from("supplier_revenue_entries")
        .select("lead_id,amount,currency,entry_status,created_at")
        .eq("entry_type", "qualified_lead")
        .in("lead_id", leadIds);
      if (revenueError) {
        console.error("Lead revenue load failed", { code: revenueError.code, message: revenueError.message });
        return NextResponse.json({ error: "Could not load lead charges. Check the hybrid revenue SQL setup." }, { status: 500 });
      }
      revenueByLead = Object.fromEntries((revenue || []).map((item: { lead_id: string; amount: number; currency: string; entry_status: string; created_at: string }) => [item.lead_id, { amount: Number(item.amount), currency: item.currency, entry_status: item.entry_status, created_at: item.created_at }]));
    }
    const leads = (data || []).map((lead: { id: string }) => ({ ...lead, supplier_progress: trackingByLead[lead.id] || null, revenue_entry: revenueByLead[lead.id] || null }));
    return NextResponse.json({ leads }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { console.error("Lead access failed", error); return NextResponse.json({ error: "Admin access is not configured." }, { status: 503 }); }
}
export async function POST(request: Request) {
  try {
    const access = await getAdmin(request); if ("response" in access) return access.response;
    const b = await request.json();
    const customer_name = typeof b.customer_name === "string" ? b.customer_name.trim().slice(0,120) : "";
    const email = typeof b.email === "string" ? b.email.trim().slice(0,254).toLowerCase() : "";
    const service_required = typeof b.service_required === "string" ? b.service_required.trim().slice(0,200) : "";
    if (!customer_name || !/^\S+@\S+\.\S+$/.test(email) || !service_required) return NextResponse.json({ error: "Customer name, valid email and service required are required." }, { status: 400 });
    if (b.consent_to_share !== true) return NextResponse.json({ error: "Confirm that the customer has explicitly agreed to their enquiry details being shared with a relevant supplier." }, { status: 400 });
    const record = {
      website_id: typeof b.website_id === "string" && b.website_id ? b.website_id : null,
      customer_name, email, service_required, job_description: service_required,
      business_name: typeof b.business_name === "string" ? b.business_name.trim().slice(0,160) || null : null,
      phone: typeof b.phone === "string" ? b.phone.trim().slice(0,40) || null : null,
      location: typeof b.location === "string" ? b.location.trim().slice(0,160) || null : null,
      message: typeof b.message === "string" ? b.message.trim().slice(0,5000) : "",
      source: "manual",
      status: statuses.includes(b.status) ? b.status : "new",
      supplier_name: typeof b.supplier_name === "string" ? b.supplier_name.trim().slice(0,160) || null : null,
      estimated_value: b.estimated_value === "" || b.estimated_value == null ? null : Number(b.estimated_value),
      consent_to_share: true,
      consent_text_version: "manual-admin-confirmation-v1"
    };
    if (record.estimated_value !== null && (!Number.isFinite(record.estimated_value) || record.estimated_value < 0)) return NextResponse.json({ error: "Estimated value must be a valid non-negative amount." }, { status: 400 });
    const { data, error } = await access.db.from("leads").insert(record).select(fields).single();
    if (error) { console.error("Manual lead create failed", { code: error.code, message: error.message }); return NextResponse.json({ error: "Could not save lead. Check the database setup and selected website." }, { status: 500 }); }
    return NextResponse.json({ lead: data }, { status: 201 });
  } catch (error) { console.error("Manual lead create failed", error); return NextResponse.json({ error: "Could not save lead." }, { status: 500 }); }
}
export async function PATCH(request: Request) {
  try {
    const access = await getAdmin(request); if ("response" in access) return access.response;
    const b = await request.json(), id = typeof b.id === "string" ? b.id : "";
    if (!id || !statuses.includes(b.status)) return NextResponse.json({ error: "A lead and valid status are required." }, { status: 400 });
    if (b.status === "sent_to_supplier") {
      const { data: lead, error: leadError } = await access.db.from("leads").select("id,supplier_id,consent_to_share").eq("id", id).maybeSingle();
      if (leadError || !lead) return NextResponse.json({ error: "Could not verify this lead before sharing." }, { status: 404 });
      if (!lead.supplier_id) return NextResponse.json({ error: "Assign an active supplier before sending this lead." }, { status: 400 });
      if (!lead.consent_to_share) return NextResponse.json({ error: "Customer sharing consent is required before sending this lead." }, { status: 403 });
      const { data: supplier, error: supplierError } = await access.db.from("suppliers").select("id,status").eq("id", lead.supplier_id).maybeSingle();
      if (supplierError || !supplier || supplier.status !== "active") return NextResponse.json({ error: "The assigned supplier is not active." }, { status: 400 });
    }
    const changes: Record<string, unknown> = { status: b.status, updated_at: new Date().toISOString() };
    if (b.supplier_name !== undefined) changes.supplier_name = typeof b.supplier_name === "string" ? b.supplier_name.trim().slice(0,160) || null : null;
    if (b.supplier_id !== undefined) changes.supplier_id = typeof b.supplier_id === "string" && b.supplier_id ? b.supplier_id : null;
    if (b.estimated_value !== undefined) {
      const value = b.estimated_value === "" || b.estimated_value === null ? null : Number(b.estimated_value);
      if (value !== null && (!Number.isFinite(value) || value < 0)) return NextResponse.json({ error: "Estimated value must be non-negative." }, { status: 400 });
      changes.estimated_value = value;
    }
    const { data, error } = await access.db.from("leads").update(changes).eq("id", id).select(fields).single();
    if (error) { console.error("Lead update failed", { code: error.code, message: error.message }); return NextResponse.json({ error: "Could not update lead." }, { status: 500 }); }
    return NextResponse.json({ lead: data });
  } catch (error) { console.error("Lead update failed", error); return NextResponse.json({ error: "Could not update lead." }, { status: 500 }); }
}
