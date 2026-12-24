import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

function getUrl() {
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!raw) throw new Error("Supabase URL is not configured.");
  const url = new URL(raw);
  url.pathname = url.pathname.replace(/(?:\\/rest\\/v1)+\\/?$/, "").replace(/\\/+$/, "");
  return url.toString().replace(/\\/$/, "");
}

async function getAdmin(request: Request) {
  const url = getUrl(), anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const allowed = (process.env.ADMIN_EMAILS || "").split(",").map(v => v.trim().toLowerCase()).filter(Boolean);
  if (!anon || !service || !allowed.length) throw new Error("Admin access is not configured.");
  const token = request.headers.get("authorization")?.replace(/^Bearer\\s+/i, "");
  if (!token) return { response: NextResponse.json({ error: "Please sign in." }, { status: 401 }) };
  const verifier = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await verifier.auth.getUser(token);
  if (error || !data.user?.email || !allowed.includes(data.user.email.toLowerCase())) return { response: NextResponse.json({ error: "You are not authorised." }, { status: 403 }) };
  return { db: createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } }) };
}

export async function GET(request: Request) {
  try {
    const access = await getAdmin(request);
    if ("response" in access) return access.response;
    const [suppliers, leads, tracking, revenue] = await Promise.all([
      access.db.from("suppliers").select("id,company_name,email,status,services,locations").order("company_name"),
      access.db.from("leads").select("id,supplier_id,service_required,location,status,created_at").not("supplier_id", "is", null),
      access.db.from("supplier_lead_tracking").select("lead_id,supplier_id,status,supplier_accepted,accepted_at"),
      access.db.from("supplier_revenue_entries").select("supplier_id,entry_type,amount,entry_status").eq("entry_type", "qualified_lead").neq("entry_status", "void")
    ]);
    const failed = [suppliers, leads, tracking, revenue].find(x => x.error);
    if (failed?.error) {
      console.error("Supplier performance load failed", failed.error.message);
      return NextResponse.json({ error: "Could not load supplier performance data. Check the supplier, lead tracking and revenue setup." }, { status: 500 });
    }
    const result = (suppliers.data || []).map((supplier: any) => {
      const assigned = (leads.data || []).filter((lead: any) => lead.supplier_id === supplier.id && lead.status === "sent_to_supplier");
      const leadIds = new Set(assigned.map((lead: any) => lead.id));
      const progress = (tracking.data || []).filter((item: any) => item.supplier_id === supplier.id && leadIds.has(item.lead_id));
      const charges = (revenue.data || []).filter((entry: any) => entry.supplier_id === supplier.id);
      const sum = (statuses: string[]) => charges.filter((entry: any) => statuses.includes(entry.entry_status)).reduce((total: number, entry: any) => total + Number(entry.amount || 0), 0);
      return {
        ...supplier,
        leads_received: assigned.length,
        accepted: progress.filter((item: any) => item.supplier_accepted).length,
        contacted: progress.filter((item: any) => item.status === "contacted").length,
        quotations_sent: progress.filter((item: any) => item.status === "quotation_sent").length,
        won: progress.filter((item: any) => item.status === "won").length,
        lost: progress.filter((item: any) => item.status === "lost").length,
        revenue_recorded: sum(["pending", "invoiced", "paid"]),
        revenue_paid: sum(["paid"]),
        revenue_outstanding: sum(["pending", "invoiced"])
      };
    });
    return NextResponse.json({ suppliers: result }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Supplier performance access failed", error);
    return NextResponse.json({ error: "Could not load supplier performance." }, { status: 503 });
  }
}
