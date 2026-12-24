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

function normalise(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}
function tokens(value: string) {
  return normalise(value).split(" ").filter(word => word.length > 2 && !["and", "the", "for", "with", "from", "service", "services"].includes(word));
}
function serviceMatch(required: string, offered: string) {
  const need = normalise(required);
  const have = normalise(offered);
  if (!need || !have) return 0;
  if (have.includes(need) || need.includes(have)) return 60;
  const wanted = tokens(need);
  const available = new Set(tokens(have));
  const overlap = wanted.filter(word => available.has(word)).length;
  if (!wanted.length || !overlap) return 0;
  return Math.round(60 * overlap / wanted.length);
}
function locationMatch(required: string, covered: string) {
  const need = normalise(required);
  const have = normalise(covered);
  if (!need || !have) return 0;
  if (have.includes(need) || need.includes(have)) return 35;
  const wanted = tokens(need);
  const available = new Set(tokens(have));
  return wanted.some(word => available.has(word)) ? 20 : 0;
}

export async function GET(request: Request) {
  try {
    const access = await getAdmin(request);
    if ("response" in access) return access.response;
    const leadId = new URL(request.url).searchParams.get("lead_id");
    if (!leadId) return NextResponse.json({ error: "A lead ID is required." }, { status: 400 });

    const { data: lead, error: leadError } = await access.db.from("leads")
      .select("id,website_id,service_required,job_description,location,supplier_id,consent_to_share")
      .eq("id", leadId).maybeSingle();
    if (leadError || !lead) return NextResponse.json({ error: "Lead not found." }, { status: 404 });

    const [{ data: suppliers, error: supplierError }, { data: links, error: linksError }] = await Promise.all([
      access.db.from("suppliers").select("id,company_name,email,services,locations,status").eq("status", "active"),
      access.db.from("supplier_websites").select("supplier_id,website_id")
    ]);
    if (supplierError || linksError) {
      console.error("Supplier matching lookup failed", { supplierError: supplierError?.message, linksError: linksError?.message });
      return NextResponse.json({ error: "Could not load supplier matching data." }, { status: 500 });
    }

    const service = String(lead.service_required || lead.job_description || "");
    const location = String(lead.location || "");
    const matches = (suppliers || []).map(supplier => {
      const serviceScore = serviceMatch(service, String(supplier.services || ""));
      const locationScore = locationMatch(location, String(supplier.locations || ""));
      const websiteLinked = !!lead.website_id && (links || []).some(link => link.supplier_id === supplier.id && link.website_id === lead.website_id);
      const score = serviceScore + locationScore + (websiteLinked ? 5 : 0);
      const reasons: string[] = [];
      if (serviceScore) reasons.push("Service match");
      if (locationScore) reasons.push("Location match");
      if (websiteLinked) reasons.push("Linked to this website");
      if (!location) reasons.push("Lead location not provided");
      return { id: supplier.id, company_name: supplier.company_name, email: supplier.email, score, reasons, service_match: serviceScore > 0, location_match: locationScore > 0, website_linked: websiteLinked, score_breakdown: { service: serviceScore, location: locationScore, website: websiteLinked ? 5 : 0, service_required: service, supplier_services: String(supplier.services || ""), lead_location: location, supplier_locations: String(supplier.locations || ""), lead_website_id: lead.website_id, website_linked: websiteLinked } };
    }).filter(item => item.service_match).sort((a, b) => b.score - a.score);

    return NextResponse.json({
      matches,
      consent_to_share: !!lead.consent_to_share,
      already_assigned: lead.supplier_id || null
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Lead matching failed", error);
    return NextResponse.json({ error: "Could not find matching suppliers." }, { status: 503 });
  }
}
