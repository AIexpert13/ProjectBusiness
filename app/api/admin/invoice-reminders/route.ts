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
function serviceClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("Supabase service role is not configured.");
  return createClient(getUrl(), key, { auth: { persistSession: false, autoRefreshToken: false } });
}
async function isAdmin(request: Request) {
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const allowed = (process.env.ADMIN_EMAILS || "").split(",").map(v => v.trim().toLowerCase()).filter(Boolean);
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!anon || !token || !allowed.length) return false;
  const verifier = createClient(getUrl(), anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await verifier.auth.getUser(token);
  return !error && !!data.user?.email && allowed.includes(data.user.email.toLowerCase());
}
function dateLabel(value: string) {
  return new Date(value + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}
async function sendReminder(db: ReturnType<typeof serviceClient>, invoice: any) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  if (!apiKey || !from) throw new Error("Invoice email is not configured.");
  if (!invoice.supplier_email) throw new Error("The supplier has no email address.");
  const balance = Number(invoice.balance_due ?? (Number(invoice.total) - Number(invoice.amount_paid || 0)));
  if (balance <= 0 || !["issued", "overdue"].includes(invoice.status)) throw new Error("This invoice has no outstanding balance.");
  const { data: recent, error: recentError } = await db.from("supplier_invoice_reminder_logs")
    .select("id,status,attempted_at,sent_at")
    .eq("invoice_id", invoice.id)
    .order("attempted_at", { ascending: false })
    .limit(1);
  if (recentError) throw recentError;
  const lastAttempt = recent?.[0];
  if (lastAttempt && Date.now() - new Date(lastAttempt.attempted_at).getTime() < 7 * 24 * 60 * 60 * 1000) {
    return { skipped: true, reason: "A reminder was attempted within the last seven days." };
  }
  const { data: log, error: logError } = await db.from("supplier_invoice_reminder_logs").insert({
    invoice_id: invoice.id, recipient_email: invoice.supplier_email, status: "pending", attempted_at: new Date().toISOString()
  }).select("id").single();
  if (logError) throw logError;
  const amount = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(balance);
  const due = dateLabel(invoice.due_date);
  const subject = "Payment reminder: " + invoice.invoice_number + " from IntentHarbour";
  const html = `<div style="font-family:Arial,sans-serif;max-width:620px;margin:auto;color:#263238;line-height:1.6">
    <h2 style="color:#243b35">IntentHarbour</h2>
    <p>Hello ${escapeHtml(invoice.supplier_name || "there")},</p>
    <p>This is a friendly reminder that invoice <strong>${escapeHtml(invoice.invoice_number)}</strong> has an outstanding balance.</p>
    <table style="border-collapse:collapse;width:100%;margin:20px 0">
      <tr><td style="padding:9px;border-bottom:1px solid #ddd">Invoice date</td><td style="padding:9px;border-bottom:1px solid #ddd">${dateLabel(invoice.invoice_date)}</td></tr>
      <tr><td style="padding:9px;border-bottom:1px solid #ddd">Due date</td><td style="padding:9px;border-bottom:1px solid #ddd">${due}</td></tr>
      <tr><td style="padding:9px;border-bottom:1px solid #ddd">Invoice total</td><td style="padding:9px;border-bottom:1px solid #ddd">${new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(Number(invoice.total))}</td></tr>
      <tr><td style="padding:9px;font-weight:bold">Outstanding balance</td><td style="padding:9px;font-weight:bold">${amount}</td></tr>
    </table>
    <p>If you have already made this payment, please reply with the payment date and reference so we can update our records. Otherwise, please arrange payment using the instructions on your invoice.</p>
    <p>Thank you,<br/>IntentHarbour Accounts</p>
  </div>`;
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [invoice.supplier_email], subject, html })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.message || "Email provider rejected the reminder.");
    await db.from("supplier_invoice_reminder_logs").update({
      status: "sent", sent_at: new Date().toISOString(), provider_message_id: result.id || null
    }).eq("id", log.id);
    return { sent: true, recipient: invoice.supplier_email };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Reminder email failed.";
    await db.from("supplier_invoice_reminder_logs").update({ status: "failed", error_message: message }).eq("id", log.id);
    throw error;
  }
}
function escapeHtml(value: string) {
  return String(value).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] || c));
}
async function processOverdue() {
  const db = serviceClient();
  const today = new Date().toISOString().slice(0, 10);
  const { data: due, error } = await db.from("supplier_invoices")
    .select("id,invoice_number,supplier_id,supplier_name,supplier_email,invoice_date,due_date,total,amount_paid,balance_due,status")
    .in("status", ["issued", "overdue"])
    .lt("due_date", today)
    .gt("balance_due", 0);
  if (error) throw error;
  let markedOverdue = 0, remindersSent = 0, skipped = 0, failed = 0;
  for (const invoice of due || []) {
    if (invoice.status === "issued") {
      const { error: updateError } = await db.from("supplier_invoices")
        .update({ status: "overdue", updated_at: new Date().toISOString() })
        .eq("id", invoice.id).eq("status", "issued");
      if (updateError) { failed++; continue; }
      invoice.status = "overdue";
      markedOverdue++;
    }
    try {
      const result = await sendReminder(db, invoice);
      if ("sent" in result && result.sent) remindersSent++;
      else skipped++;
    } catch (e) {
      console.error("Invoice reminder failed for " + invoice.invoice_number, e);
      failed++;
    }
  }
  return { checked: (due || []).length, marked_overdue: markedOverdue, reminders_sent: remindersSent, skipped, failed, checked_date: today };
}
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== "Bearer " + secret) {
    return NextResponse.json({ error: "Unauthorised cron request." }, { status: 401 });
  }
  try {
    return NextResponse.json({ success: true, ...(await processOverdue()) });
  } catch (error) {
    console.error("Overdue invoice processing failed", error);
    return NextResponse.json({ error: "Overdue invoice processing failed." }, { status: 500 });
  }
}
export async function POST(request: Request) {
  try {
    if (!await isAdmin(request)) return NextResponse.json({ error: "You are not authorised." }, { status: 403 });
    const db = serviceClient();
    const body = await request.json().catch(() => ({}));
    if (typeof body.invoice_id === "string") {
      const { data: invoice, error } = await db.from("supplier_invoices")
        .select("id,invoice_number,supplier_id,supplier_name,supplier_email,invoice_date,due_date,total,amount_paid,balance_due,status")
        .eq("id", body.invoice_id).single();
      if (error || !invoice) return NextResponse.json({ error: "Invoice not found." }, { status: 404 });
      const result = await sendReminder(db, invoice);
      return NextResponse.json({ success: true, ...result, message: "sent" in result ? "Payment reminder sent." : result.reason });
    }
    return NextResponse.json({ success: true, ...(await processOverdue()) });
  } catch (error) {
    console.error("Manual overdue invoice processing failed", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not process overdue invoices." }, { status: 500 });
  }
}
