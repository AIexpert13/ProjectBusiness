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
async function getSupplier(request: Request) {
  const url = getUrl(), anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!anon || !service) throw new Error("Supplier portal is not configured.");
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return { response: NextResponse.json({ error: "Please sign in." }, { status: 401 }) };
  const auth = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: userData, error: authError } = await auth.auth.getUser(token);
  if (authError || !userData.user?.email) return { response: NextResponse.json({ error: "Your session is invalid. Please sign in again." }, { status: 401 }) };
  const db = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: supplier, error } = await db.from("suppliers").select("id,company_name,contact_name,email,status").ilike("email", userData.user.email).maybeSingle();
  if (error) throw error;
  if (!supplier || supplier.status !== "active") return { response: NextResponse.json({ error: "Your supplier account is not active. Please contact IntentHarbour." }, { status: 403 }) };
  return { db, supplier };
}
export async function GET(request: Request) {
  try {
    const access = await getSupplier(request);
    if ("response" in access) return access.response;
    const { db, supplier } = access;
    const { data: leads, error } = await db.from("leads").select("*").eq("supplier_id", supplier.id).eq("consent_to_share", true).eq("status", "sent_to_supplier").order("created_at", { ascending: false });
    if (error) throw error;
    const ids = (leads || []).map((lead: { id: string }) => lead.id);
    let tracking: Record<string, { status: string; supplier_note: string | null; updated_at: string; supplier_accepted: boolean; accepted_at: string | null; acceptance_note: string | null }> = {};
    if (ids.length) {
      const { data: records, error: trackingError } = await db.from("supplier_lead_tracking").select("lead_id,status,supplier_note,updated_at,supplier_accepted,accepted_at,acceptance_note").eq("supplier_id", supplier.id).in("lead_id", ids);
      if (trackingError) throw trackingError;
      for (const item of records || []) tracking[item.lead_id] = { status: item.status, supplier_note: item.supplier_note, updated_at: item.updated_at, supplier_accepted: item.supplier_accepted, accepted_at: item.accepted_at, acceptance_note: item.acceptance_note };
    }
    return NextResponse.json({ supplier: { company_name: supplier.company_name, contact_name: supplier.contact_name }, leads: leads || [], tracking }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Supplier portal load failed", error);
    return NextResponse.json({ error: "Could not load supplier portal. Please refresh and try again." }, { status: 500 });
  }
}
export async function PATCH(request: Request) {
  try {
    const access = await getSupplier(request);
    if ("response" in access) return access.response;
    const { db, supplier } = access;
    const body = await request.json();
    const leadId = typeof body.lead_id === "string" ? body.lead_id : "";
    if (body.action === "accept") {
      if (!leadId) return NextResponse.json({ error: "Lead reference is missing." }, { status: 400 });
      const acceptanceNote = typeof body.acceptance_note === "string" ? body.acceptance_note.trim().slice(0, 2000) : "";
      const { data: lead, error: leadError } = await db.from("leads").select("id").eq("id", leadId).eq("supplier_id", supplier.id).eq("consent_to_share", true).eq("status", "sent_to_supplier").maybeSingle();
      if (leadError || !lead) return NextResponse.json({ error: "This lead is not available to your supplier account." }, { status: 404 });
      const { data: existing, error: existingError } = await db.from("supplier_lead_tracking").select("supplier_accepted").eq("lead_id", leadId).eq("supplier_id", supplier.id).maybeSingle();
      if (existingError) throw existingError;
      if (existing?.supplier_accepted) return NextResponse.json({ error: "You have already accepted this lead as genuine and usable." }, { status: 409 });
      const { data: terms, error: termsError } = await db.from("supplier_commercial_terms").select("qualified_lead_fee,currency,billing_status").eq("supplier_id", supplier.id).maybeSingle();
      if (termsError) throw termsError;
      const { error: updateError } = await db.from("supplier_lead_tracking").upsert({
        lead_id: leadId, supplier_id: supplier.id, status: existing?.status || "received",
        supplier_accepted: true, accepted_at: new Date().toISOString(),
        acceptance_note: acceptanceNote || null, updated_at: new Date().toISOString()
      }, { onConflict: "lead_id" });
      if (updateError) throw updateError;
      const fee = Number(terms?.qualified_lead_fee || 0);
      let chargeCreated = false;
      if (fee > 0 && terms?.billing_status === "active") {
        const { error: chargeError } = await db.from("supplier_revenue_entries").upsert({
          supplier_id: supplier.id, lead_id: leadId, entry_type: "qualified_lead",
          description: "Supplier-accepted genuine and usable lead", amount: fee,
          currency: terms?.currency || "GBP", entry_status: "pending"
        }, { onConflict: "lead_id", ignoreDuplicates: true });
        if (chargeError) throw chargeError;
        chargeCreated = true;
      }
      return NextResponse.json({ accepted: true, charge_created: chargeCreated, amount: chargeCreated ? fee : 0, currency: terms?.currency || "GBP" });
    }
    const status = typeof body.status === "string" ? body.status : "";
    const allowed = ["received", "contacted", "quotation_sent", "won", "lost"];
    if (!leadId || !allowed.includes(status)) return NextResponse.json({ error: "Choose a valid lead status." }, { status: 400 });
    const note = typeof body.supplier_note === "string" ? body.supplier_note.trim().slice(0, 2000) : "";
    const { data: lead, error: leadError } = await db.from("leads").select("id").eq("id", leadId).eq("supplier_id", supplier.id).eq("consent_to_share", true).eq("status", "sent_to_supplier").maybeSingle();
    if (leadError || !lead) return NextResponse.json({ error: "This lead is not available to your supplier account." }, { status: 404 });
    const { data, error } = await db.from("supplier_lead_tracking").upsert({
      lead_id: leadId, supplier_id: supplier.id, status, supplier_note: note || null, updated_at: new Date().toISOString()
    }, { onConflict: "lead_id" }).select("lead_id,status,supplier_note,updated_at").single();
    if (error) throw error;
    return NextResponse.json({ tracking: data });
  } catch (error) {
    console.error("Supplier lead update failed", error);
    return NextResponse.json({ error: "Could not update lead progress. Please try again." }, { status: 500 });
  }
}
