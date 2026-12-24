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

function escapeHtml(value: unknown) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[char] as string));
}

function dateLabel(value: string) {
  return new Date(value + "T00:00:00").toLocaleDateString("en-GB", {
    day: "numeric", month: "long", year: "numeric", timeZone: "Europe/London"
  });
}

export async function POST(request: Request) {
  let db: ReturnType<typeof createClient> | undefined;
  let logId: string | undefined;
  try {
    const access = await getAdmin(request);
    if ("response" in access) return access.response;
    db = access.db;

    if (!process.env.RESEND_API_KEY || !process.env.RESEND_FROM_EMAIL) {
      return NextResponse.json({
        error: "Invoice email is not configured. Add RESEND_API_KEY and RESEND_FROM_EMAIL to Vercel Production environment variables, then redeploy."
      }, { status: 503 });
    }

    const body = await request.json();
    const invoiceId = typeof body.invoice_id === "string" ? body.invoice_id : "";
    if (!invoiceId) return NextResponse.json({ error: "Invoice ID is required." }, { status: 400 });

    const { data: invoice, error: invoiceError } = await db
      .from("supplier_invoices")
      .select("*,supplier_invoice_items(*)")
      .eq("id", invoiceId)
      .single();
    if (invoiceError || !invoice) return NextResponse.json({ error: "Invoice not found." }, { status: 404 });
    if (!["issued", "overdue"].includes(invoice.status)) {
      return NextResponse.json({ error: "Only issued or overdue invoices can be emailed." }, { status: 409 });
    }
    const recipient = String(invoice.supplier_email || "").trim();
    if (!recipient || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
      return NextResponse.json({ error: "This supplier does not have a valid billing email address. Update the supplier record and create a new invoice." }, { status: 400 });
    }

    const { data: previous, error: previousError } = await db
      .from("supplier_invoice_email_logs")
      .select("id")
      .eq("invoice_id", invoiceId)
      .eq("status", "sent")
      .limit(1);
    if (previousError) throw previousError;
    if (previous?.length) {
      return NextResponse.json({ error: "This invoice has already been emailed successfully. Duplicate sending is blocked." }, { status: 409 });
    }

    const { data: log, error: logError } = await db
      .from("supplier_invoice_email_logs")
      .insert({ invoice_id: invoiceId, recipient_email: recipient, status: "pending" })
      .select("id")
      .single();
    if (logError || !log) throw logError || new Error("Could not create email audit record.");
    logId = log.id;

    const currency = invoice.currency || "GBP";
    const money = (amount: number) => new Intl.NumberFormat("en-GB", { style: "currency", currency }).format(Number(amount || 0));
    const rows = (invoice.supplier_invoice_items || []).map((item: any) =>
      '<tr><td style="padding:12px 8px;border-bottom:1px solid #e8e5df;">' + escapeHtml(item.description) +
      '</td><td style="padding:12px 8px;border-bottom:1px solid #e8e5df;text-align:right;white-space:nowrap;">' +
      money(Number(item.line_total)) + '</td></tr>'
    ).join("");
    const subject = "IntentHarbour invoice " + invoice.invoice_number;
    const html = '<div style="margin:0;background:#f7f6f2;padding:32px 12px;font-family:Arial,sans-serif;color:#24251f;">' +
      '<div style="max-width:620px;margin:0 auto;background:#ffffff;border:1px solid #e8e5df;border-radius:12px;overflow:hidden;">' +
      '<div style="padding:26px 30px;background:#252b27;color:#ffffff;"><div style="font-size:22px;font-weight:700;letter-spacing:-.5px;">IntentHarbour</div><div style="margin-top:5px;font-size:11px;letter-spacing:2px;color:#d6d7cf;">SUPPLIER INVOICE</div></div>' +
      '<div style="padding:30px;"><p style="margin:0 0 8px;color:#73766e;font-size:13px;">Invoice for</p><h1 style="font-size:21px;margin:0 0 22px;">' + escapeHtml(invoice.supplier_name) + '</h1>' +
      '<table style="width:100%;font-size:14px;border-collapse:collapse;margin-bottom:24px;"><tr><td style="padding:7px 0;color:#73766e;">Invoice number</td><td style="text-align:right;font-weight:700;">' + escapeHtml(invoice.invoice_number) + '</td></tr>' +
      '<tr><td style="padding:7px 0;color:#73766e;">Invoice date</td><td style="text-align:right;">' + dateLabel(invoice.invoice_date) + '</td></tr>' +
      '<tr><td style="padding:7px 0;color:#73766e;">Payment due</td><td style="text-align:right;font-weight:700;">' + dateLabel(invoice.due_date) + '</td></tr></table>' +
      '<table style="width:100%;border-collapse:collapse;font-size:14px;"><thead><tr style="background:#f7f6f2;"><th style="padding:12px 8px;text-align:left;">Description</th><th style="padding:12px 8px;text-align:right;">Amount</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<div style="display:flex;justify-content:space-between;padding:20px 8px;border-top:2px solid #252b27;font-size:18px;font-weight:700;"><span>Total due</span><span>' + money(Number(invoice.total)) + '</span></div>' +
      '<p style="margin:24px 0 0;font-size:13px;line-height:1.6;color:#62665e;">Please use the invoice number as your payment reference. If you have any questions about this invoice or need payment instructions, please contact IntentHarbour.</p>' +
      '<p style="margin:24px 0 0;font-size:13px;color:#62665e;">Kind regards,<br><strong>IntentHarbour</strong></p></div></div></div>';

    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: "Bearer " + process.env.RESEND_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.RESEND_FROM_EMAIL, to: [recipient], subject, html })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      const message = typeof result.message === "string" ? result.message : "Email provider rejected the request (HTTP " + response.status + ").";
      await db.from("supplier_invoice_email_logs").update({ status: "failed", error_message: message }).eq("id", logId);
      return NextResponse.json({ error: message }, { status: 502 });
    }

    const { error: updateError } = await db.from("supplier_invoice_email_logs")
      .update({ status: "sent", provider_message_id: result.id || null, sent_at: new Date().toISOString() })
      .eq("id", logId);
    if (updateError) throw updateError;

    return NextResponse.json({ message: "Invoice emailed successfully to " + recipient + ".", recipient, sent_at: new Date().toISOString() });
  } catch (error) {
    console.error("Invoice email failed", error);
    if (db && logId) {
      await db.from("supplier_invoice_email_logs")
        .update({ status: "failed", error_message: error instanceof Error ? error.message : "Unexpected email error." })
        .eq("id", logId);
    }
    return NextResponse.json({ error: "Could not email the invoice. Check the email configuration and try again." }, { status: 500 });
  }
}
