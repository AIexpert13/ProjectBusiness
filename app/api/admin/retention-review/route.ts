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

function cutoffMonths(months: number) {
  const d = new Date();
  d.setUTCMonth(d.getUTCMonth() - months);
  return d.toISOString();
}
function cutoffYears(years: number) {
  const d = new Date();
  d.setUTCFullYear(d.getUTCFullYear() - years);
  return d.toISOString();
}

export async function GET(request: Request) {
  try {
    const auth = await getAdmin(request);
    if ("response" in auth) return auth.response;
    const db = auth.db;
    const definitions = [
      { key: "customerEnquiries", label: "Customer enquiries", table: "leads", dateField: "created_at", months: 24, note: "Review closed or inactive enquiries. Check supplier, charge, invoice and dispute links before any anonymisation." },
      { key: "partnershipEnquiries", label: "Partnership enquiries", table: "partner_enquiries", dateField: "created_at", months: 24, note: "Review enquiries where no continuing business relationship exists." },
      { key: "supplierProspects", label: "Unconverted supplier prospects", table: "suppliers", dateField: "created_at", months: 24, status: "prospect", note: "Review only unconverted prospects. Do not include active supplier accounts." },
      { key: "routineNotifications", label: "Routine enquiry and supplier notification logs", table: "supplier_notification_logs", dateField: "created_at", months: 12, note: "Check complaint or dispute relevance before removing audit history." },
      { key: "customerNotifications", label: "Customer acknowledgement email logs", table: "customer_notification_logs", dateField: "created_at", months: 12, note: "Routine delivery records; retain longer only for a documented reason." },
      { key: "supplierInvoiceNotifications", label: "Invoice email and reminder logs", table: "supplier_invoice_email_logs", dateField: "created_at", years: 6, note: "Keep with financial evidence where needed." },
      { key: "paymentNotifications", label: "Payment notification logs", table: "supplier_invoice_payment_notification_logs", dateField: "created_at", years: 6, note: "Keep with the related payment evidence." },
      { key: "invoices", label: "Supplier invoices", table: "supplier_invoices", dateField: "invoice_date", years: 6, note: "Do not delete through lead cleanup. Check accounting and tax obligations." },
      { key: "payments", label: "Supplier invoice payments", table: "supplier_invoice_payments", dateField: "payment_date", years: 6, note: "Preserve payment evidence and invoice relationships." }
    ] as const;

    const results = await Promise.all(definitions.map(async item => {
      const cutoff = "years" in item ? cutoffYears(item.years) : cutoffMonths(item.months);
      let totalQuery = db.from(item.table).select("id", { count: "exact", head: true });
      let dueQuery = db.from(item.table).select("id", { count: "exact", head: true }).lt(item.dateField, cutoff);
      if ("status" in item) {
        totalQuery = totalQuery.eq("status", item.status);
        dueQuery = dueQuery.eq("status", item.status);
      }
      const [total, due] = await Promise.all([totalQuery, dueQuery]);
      const error = total.error || due.error;
      if (error) return { key: item.key, label: item.label, available: false, total: null, due: null, cutoff, note: item.note, error: "Table or date field unavailable. Check database setup." };
      return { key: item.key, label: item.label, available: true, total: total.count || 0, due: due.count || 0, cutoff, note: item.note };
    }));
    return NextResponse.json({ generatedAt: new Date().toISOString(), items: results, automaticDeletionEnabled: false }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Retention report failed", error);
    return NextResponse.json({ error: "Could not generate the retention review report." }, { status: 500 });
  }
}
