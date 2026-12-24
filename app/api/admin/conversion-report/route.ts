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

const monthKey = (value: string) => value.slice(0, 7);
const money = (items: any[], type: string, statuses: string[]) => items.filter(x => x.entry_type === type && statuses.includes(x.entry_status)).reduce((n, x) => n + Number(x.amount || 0), 0);

export async function GET(request: Request) {
  try {
    const access = await getAdmin(request);
    if ("response" in access) return access.response;
    const [websites, suppliers, leads, tracking, entries, terms] = await Promise.all([
      access.db.from("website_projects").select("id,name,industry,status").order("name"),
      access.db.from("suppliers").select("id,company_name,status").order("company_name"),
      access.db.from("leads").select("id,website_id,supplier_id,status,created_at"),
      access.db.from("supplier_lead_tracking").select("lead_id,supplier_id,status,supplier_accepted,accepted_at,updated_at"),
      access.db.from("supplier_revenue_entries").select("id,supplier_id,lead_id,entry_type,amount,entry_status,created_at,period_start").neq("entry_status", "void"),
      access.db.from("supplier_commercial_terms").select("supplier_id,monthly_fee,qualified_lead_fee,billing_status")
    ]);
    const failed = [websites, suppliers, leads, tracking, entries, terms].find(x => x.error);
    if (failed?.error) {
      console.error("Conversion report load failed", failed.error.message);
      return NextResponse.json({ error: "Could not load report data. Check the lead tracking and hybrid revenue setup." }, { status: 500 });
    }

    const leadRows = leads.data || [], entryRows = entries.data || [], trackingRows = tracking.data || [];
    const now = new Date();
    const months = Array.from({ length: 6 }, (_, i) => {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (5 - i), 1));
      return { key: d.toISOString().slice(0, 7), label: d.toLocaleDateString("en-GB", { month: "short", year: "2-digit", timeZone: "UTC" }) };
    });
    const monthData = months.map(m => {
      const monthLeads = leadRows.filter(x => monthKey(x.created_at) === m.key);
      const monthEntries = entryRows.filter(x => monthKey(x.created_at) === m.key);
      return {
        month: m.label, leads: monthLeads.length,
        accepted: monthLeads.filter(l => trackingRows.some(t => t.lead_id === l.id && t.supplier_accepted)).length,
        won: monthLeads.filter(l => trackingRows.some(t => t.lead_id === l.id && t.status === "won")).length,
        monthlyRecorded: money(monthEntries, "monthly_fee", ["pending", "invoiced", "paid"]),
        qualifiedRecorded: money(monthEntries, "qualified_lead", ["pending", "invoiced", "paid"]),
        collected: monthEntries.filter(x => x.entry_status === "paid").reduce((n, x) => n + Number(x.amount || 0), 0)
      };
    });

    const supplierRows = (suppliers.data || []).map(s => {
      const assigned = leadRows.filter(l => l.supplier_id === s.id);
      const related = entryRows.filter(e => e.supplier_id === s.id);
      const accepted = assigned.filter(l => trackingRows.some(t => t.lead_id === l.id && t.supplier_accepted)).length;
      const won = assigned.filter(l => trackingRows.some(t => t.lead_id === l.id && t.status === "won")).length;
      const recorded = related.filter(e => ["pending", "invoiced", "paid"].includes(e.entry_status));
      const paid = related.filter(e => e.entry_status === "paid");
      return {
        id: s.id, name: s.company_name, status: s.status, leads: assigned.length, accepted, won,
        acceptanceRate: assigned.length ? accepted / assigned.length * 100 : 0,
        winRate: accepted ? won / accepted * 100 : 0,
        monthlyRecorded: money(recorded, "monthly_fee", ["pending", "invoiced", "paid"]),
        qualifiedRecorded: money(recorded, "qualified_lead", ["pending", "invoiced", "paid"]),
        paid: paid.reduce((n, e) => n + Number(e.amount || 0), 0),
        outstanding: recorded.filter(e => ["pending", "invoiced"].includes(e.entry_status)).reduce((n, e) => n + Number(e.amount || 0), 0)
      };
    });

    const websiteRows = (websites.data || []).map(w => {
      const websiteLeads = leadRows.filter(l => l.website_id === w.id);
      const ids = new Set(websiteLeads.map(l => l.id));
      const related = entryRows.filter(e => e.lead_id && ids.has(e.lead_id));
      return {
        id: w.id, name: w.name, industry: w.industry, status: w.status, leads: websiteLeads.length,
        sent: websiteLeads.filter(l => l.supplier_id && ["sent_to_supplier", "converted", "won", "lost"].includes(l.status)).length,
        won: websiteLeads.filter(l => trackingRows.some(t => t.lead_id === l.id && t.status === "won")).length,
        qualifiedRecorded: money(related, "qualified_lead", ["pending", "invoiced", "paid"]),
        qualifiedPaid: money(related, "qualified_lead", ["paid"])
      };
    });

    const recordedEntries = entryRows.filter(e => ["pending", "invoiced", "paid"].includes(e.entry_status));
    const totals = {
      leads: leadRows.length,
      accepted: trackingRows.filter(t => t.supplier_accepted).length,
      won: trackingRows.filter(t => t.status === "won").length,
      monthlyRecorded: money(recordedEntries, "monthly_fee", ["pending", "invoiced", "paid"]),
      qualifiedRecorded: money(recordedEntries, "qualified_lead", ["pending", "invoiced", "paid"]),
      paid: recordedEntries.filter(e => e.entry_status === "paid").reduce((n, e) => n + Number(e.amount || 0), 0),
      outstanding: recordedEntries.filter(e => ["pending", "invoiced"].includes(e.entry_status)).reduce((n, e) => n + Number(e.amount || 0), 0),
      activeMonthlyCommitment: (terms.data || []).filter(t => t.billing_status === "active").reduce((n, t) => n + Number(t.monthly_fee || 0), 0)
    };
    return NextResponse.json({ totals, months: monthData, suppliers: supplierRows, websites: websiteRows }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Conversion report access failed", error);
    return NextResponse.json({ error: "Could not load the conversion and revenue report." }, { status: 503 });
  }
}
