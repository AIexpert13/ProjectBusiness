import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";
function getUrl() {
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!raw) throw new Error("Supabase URL is not configured");
  const url = new URL(raw);
  url.pathname = url.pathname.replace(/(?:\/rest\/v1)+\/?$/, "").replace(/\/+$/, "");
  return url.toString().replace(/\/$/, "");
}
function escapeHtml(value: unknown) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[char] as string));
}
async function sendCustomerConfirmation(db: any, lead: any) {
  const recipient = String(lead.email || "").trim().toLowerCase();
  if (!recipient || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
    return { sent: false, message: "Your enquiry was received, but the confirmation email address was invalid." };
  }
  const { data: log, error: logError } = await db.from("customer_notification_logs")
    .insert({ lead_id: lead.id, recipient_email: recipient, status: "pending" })
    .select("id").single();
  if (logError) {
    console.error("Customer confirmation audit insert failed", { code: logError.code, message: logError.message });
    return { sent: false, message: "Your enquiry was received, but its confirmation email could not be logged." };
  }
  if (!process.env.RESEND_API_KEY || !process.env.RESEND_FROM_EMAIL) {
    await db.from("customer_notification_logs").update({ status: "failed", error_message: "Email service is not configured." }).eq("id", log.id);
    return { sent: false, message: "Your enquiry was received, but the confirmation email service is not configured." };
  }
  const reference = "IH-" + String(lead.id).replace(/-/g, "").slice(0, 8).toUpperCase();
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://project-business-iota.vercel.app";
  const customerName = escapeHtml(lead.customer_name);
  const service = escapeHtml(lead.service_required || lead.job_description || "Not specified");
  const location = escapeHtml(lead.location || "Not specified");
  const subject = "We've received your enquiry (" + reference + ")";
  const html = '<div style="margin:0;background:#f6f7f3;padding:32px 12px;font-family:Arial,sans-serif;color:#26332d;"><div style="max-width:580px;margin:0 auto;background:#fff;border:1px solid #e4e9e3;border-radius:10px;overflow:hidden;"><div style="padding:24px 28px;background:#203b35;color:#fff;font-size:21px;font-weight:700;">IntentHarbour</div><div style="padding:28px;"><p style="font-size:14px;color:#5c6c63;">Hello ' + customerName + ',</p><h1 style="font-size:23px;margin:8px 0 12px;">Thank you. We have received your enquiry.</h1><p style="font-size:14px;line-height:1.7;color:#5c6c63;">Your request has been submitted successfully. Keep the reference below if you need to contact us about it.</p><div style="margin:22px 0;padding:16px;background:#f5f7f3;border-radius:6px;"><p style="margin:0 0 6px;font-size:12px;color:#78877e;">YOUR ENQUIRY REFERENCE</p><p style="margin:0 0 16px;font-size:19px;font-weight:700;">' + reference + '</p><p style="margin:0 0 6px;font-size:12px;color:#78877e;">SERVICE REQUESTED</p><p style="margin:0 0 14px;font-size:15px;font-weight:700;">' + service + '</p><p style="margin:0 0 6px;font-size:12px;color:#78877e;">LOCATION</p><p style="margin:0;font-size:15px;font-weight:700;">' + location + '</p></div><p style="font-size:14px;line-height:1.7;color:#5c6c63;">If you agreed to your details being shared, a relevant independent service provider may contact you directly to discuss your request. Please reply to this email if you believe you did not submit the enquiry.</p><p style="font-size:13px;color:#5c6c63;">Kind regards,<br><strong>IntentHarbour</strong></p><p style="font-size:11px;line-height:1.6;color:#89958e;">This is an acknowledgement of your enquiry, not a booking or confirmation that a provider has accepted the work.</p><p style="font-size:11px;color:#89958e;"><a href="' + siteUrl + '" style="color:#496b5d;">Visit IntentHarbour</a></p></div></div></div>';
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: "Bearer " + process.env.RESEND_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.RESEND_FROM_EMAIL, to: [recipient], subject, html })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      const message = typeof result.message === "string" ? result.message : "Email provider rejected the request (HTTP " + response.status + ").";
      await db.from("customer_notification_logs").update({ status: "failed", error_message: message }).eq("id", log.id);
      console.error("Customer confirmation email failed", message);
      return { sent: false, message: "Your enquiry was received, but the confirmation email could not be sent." };
    }
    await db.from("customer_notification_logs").update({ status: "sent", provider_message_id: result.id || null, sent_at: new Date().toISOString() }).eq("id", log.id);
    return { sent: true, message: "Confirmation email sent to " + recipient + ".", reference };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unexpected email error.";
    await db.from("customer_notification_logs").update({ status: "failed", error_message: message }).eq("id", log.id);
    console.error("Customer confirmation email failed", error);
    return { sent: false, message: "Your enquiry was received, but the confirmation email could not be sent." };
  }
}
export async function POST(request: Request) {
  try {
    const body = await request.json();
    // Honeypot field for basic automated-spam filtering.
    if (typeof body.website_url === "string" && body.website_url.trim()) return NextResponse.json({ success: true });
    const customer_name = typeof body.customer_name === "string" ? body.customer_name.trim().slice(0,120) : "";
    const email = typeof body.email === "string" ? body.email.trim().slice(0,254).toLowerCase() : "";
    const service_required = typeof body.service_required === "string" ? body.service_required.trim().slice(0,200) : "";
    if (!customer_name || !/^\S+@\S+\.\S+$/.test(email) || !service_required) return NextResponse.json({ error: "Please provide your name, a valid email and the service you need." }, { status: 400 });
    if (body.consent_to_share !== true) return NextResponse.json({ error: "Please confirm that your enquiry can be shared with a relevant service provider so they can respond." }, { status: 400 });
    const url = getUrl(), key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!key) throw new Error("Lead capture is not configured");
    const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const record = {
      website_id: typeof body.website_id === "string" && body.website_id ? body.website_id : null,
      customer_name, email, service_required, job_description: service_required, consent_to_share: true,
      business_name: typeof body.business_name === "string" ? body.business_name.trim().slice(0,160) || null : null,
      phone: typeof body.phone === "string" ? body.phone.trim().slice(0,40) || null : null,
      location: typeof body.location === "string" ? body.location.trim().slice(0,160) || null : null,
      source_url: typeof body.source_url === "string" ? body.source_url.trim().slice(0,1000) || null : null,
      consent_text_version: typeof body.consent_text_version === "string" ? body.consent_text_version.trim().slice(0,100) || null : null,
      message: typeof body.message === "string" ? body.message.trim().slice(0,5000) : "",
      source: typeof body.source === "string" ? body.source.trim().slice(0,160) || "website" : "website",
      status: "new"
    };
    const { data: lead, error } = await db.from("leads").insert(record).select("id,customer_name,email,service_required,job_description,location").single();
    if (error || !lead) {
      console.error("Public lead capture failed", { code: error?.code, message: error?.message });
      return NextResponse.json({ error: "We couldn't submit your enquiry just now. Please try again shortly." }, { status: 500 });
    }
    const notification = await sendCustomerConfirmation(db, lead);
    const reference = notification.reference || ("IH-" + String(lead.id).replace(/-/g, "").slice(0, 8).toUpperCase());
    return NextResponse.json({ success: true, reference, notification: { sent: notification.sent, message: notification.message } }, { status: 201 });
  } catch (error) {
    console.error("Public lead capture failed", error);
    return NextResponse.json({ error: "We couldn't submit your enquiry just now. Please try again shortly." }, { status: 500 });
  }
}
