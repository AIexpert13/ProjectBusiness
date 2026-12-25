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
  return {
    db: createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } }),
    email: data.user.email
  };
}

const cutoffMonths = (months: number) => {
  const d = new Date();
  d.setUTCMonth(d.getUTCMonth() - months);
  return d.toISOString();
};

const sources = {
  customer_enquiry: { table: "leads", months: 24 },
  partnership_enquiry: { table: "partner_enquiries", months: 24 },
  supplier_prospect: { table: "suppliers", months: 24 }
} as const;

type RecordType = keyof typeof sources;
const validTypes = Object.keys(sources) as RecordType[];
const validDecisions = ["retain", "approved_for_anonymisation", "legal_hold"] as const;

export async function GET(request: Request) {
  try {
    const auth = await getAdmin(request);
    if ("response" in auth) return auth.response;
    const db = auth.db;
    const cut = cutoffMonths(24);

    const [leads, partners, suppliers, actions] = await Promise.all([
      db.from("leads").select("id,created_at,status,customer_name,service_required,location").lt("created_at", cut)
        .in("status", ["won", "lost", "rejected", "duplicate", "converted"]).order("created_at", { ascending: true }).limit(200),
      db.from("partner_enquiries").select("id,created_at,status,business_name,contact_name,industry_services").lt("created_at", cut)
        .order("created_at", { ascending: true }).limit(200),
      db.from("suppliers").select("id,created_at,status,company_name,services,locations").eq("status", "prospect").lt("created_at", cut)
        .order("created_at", { ascending: true }).limit(200),
      db.from("retention_review_actions").select("id,record_type,record_id,decision,reason,reviewed_by,reviewed_at")
        .order("reviewed_at", { ascending: false }).limit(1000)
    ]);

    const sourceError = leads.error || partners.error || suppliers.error;
    if (sourceError) {
      console.error("Retention candidates query failed", sourceError);
      return NextResponse.json({ error: "Could not load review candidates. Check that the source tables have the expected fields." }, { status: 500 });
    }
    if (actions.error) {
      console.error("Retention action history query failed", actions.error);
      return NextResponse.json({ error: "Could not load the retention decision register." }, { status: 500 });
    }

    const latest = new Map<string, any>();
    for (const action of actions.data || []) {
      const key = action.record_type + ":" + action.record_id;
      if (!latest.has(key)) latest.set(key, action);
    }
    const candidates = [
      ...(leads.data || []).map((r: any) => ({ ...r, record_type: "customer_enquiry" as const, display_name: r.customer_name, summary: [r.service_required, r.location].filter(Boolean).join(" · ") })),
      ...(partners.data || []).map((r: any) => ({ ...r, record_type: "partnership_enquiry" as const, display_name: r.business_name || r.contact_name, summary: r.industry_services || "Partnership enquiry" })),
      ...(suppliers.data || []).map((r: any) => ({ ...r, record_type: "supplier_prospect" as const, display_name: r.company_name, summary: [r.services, r.locations].filter(Boolean).join(" · ") }))
    ].map((r: any) => ({ ...r, latest_action: latest.get(r.record_type + ":" + r.id) || null }));

    return NextResponse.json({
      generated_at: new Date().toISOString(),
      candidates,
      actions: actions.data || [],
      limit_per_category: 200,
      automatic_deletion_enabled: false
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Retention action list failed", error);
    return NextResponse.json({ error: "Could not load retention review actions." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const auth = await getAdmin(request);
    if ("response" in auth) return auth.response;
    const body = await request.json();
    const record_type = body.record_type as RecordType;
    const record_id = typeof body.record_id === "string" ? body.record_id : "";
    const decision = typeof body.decision === "string" ? body.decision : "";
    const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 1000) : "";

    if (!validTypes.includes(record_type) || !record_id || !(validDecisions as readonly string[]).includes(decision) || reason.length < 10) {
      return NextResponse.json({ error: "Choose a valid record, decision and provide a reason of at least 10 characters." }, { status: 400 });
    }

    const source = sources[record_type];
    const cutoff = cutoffMonths(source.months);
    let query = auth.db.from(source.table).select("id,created_at,status").eq("id", record_id).lt("created_at", cutoff);
    if (record_type === "supplier_prospect") query = query.eq("status", "prospect");
    if (record_type === "customer_enquiry") query = query.in("status", ["won", "lost", "rejected", "duplicate", "converted"]);
    const { data: record, error: recordError } = await query.maybeSingle();
    if (recordError || !record) {
      return NextResponse.json({ error: "This record is no longer eligible for review. Refresh the list and check its current status." }, { status: 409 });
    }

    const { data, error } = await auth.db.from("retention_review_actions").insert({
      record_type, record_id, decision, reason,
      reviewed_by: auth.email,
      reviewed_at: new Date().toISOString()
    }).select("id,record_type,record_id,decision,reason,reviewed_by,reviewed_at").single();

    if (error) {
      console.error("Retention decision insert failed", error);
      return NextResponse.json({ error: "Could not save the review decision." }, { status: 500 });
    }
    return NextResponse.json({ action: data }, { status: 201 });
  } catch (error) {
    console.error("Retention decision save failed", error);
    return NextResponse.json({ error: "Could not save the review decision." }, { status: 500 });
  }
}
