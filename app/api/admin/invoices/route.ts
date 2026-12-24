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

export async function GET(request: Request) {
  try {
    const access = await getAdmin(request);
    if ("response" in access) return access.response;
    const [invoices, suppliers, pending] = await Promise.all([
      access.db.from("supplier_invoices").select("*,supplier_invoice_items(*),supplier_invoice_email_logs(*),supplier_invoice_payments(*),supplier_invoice_payment_notification_logs(*),supplier_invoice_reminder_logs(*)").order("created_at", { ascending: false }),
      access.db.from("suppliers").select("id,company_name,email").order("company_name"),
      access.db.from("supplier_revenue_entries").select("id,supplier_id,description,amount,currency,created_at").eq("entry_status", "pending").is("invoice_id", null).order("created_at", { ascending: true })
    ]);
    if (invoices.error || suppliers.error || pending.error) {
      console.error("Invoice dashboard load failed", { invoices: invoices.error?.message, suppliers: suppliers.error?.message, pending: pending.error?.message });
      return NextResponse.json({ error: "Could not load invoices. Check that the supplier invoicing SQL has been run." }, { status: 500 });
    }
    return NextResponse.json({ invoices: invoices.data || [], suppliers: suppliers.data || [], pending_entries: pending.data || [] }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Invoice dashboard access failed", error);
    return NextResponse.json({ error: "Could not load supplier invoices." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  try {
    const access = await getAdmin(request);
    if ("response" in access) return access.response;
    const body = await request.json();
    if (body.action === "record_payment") {
      const invoice_id = typeof body.invoice_id === "string" ? body.invoice_id : "";
      const amount = Number(body.amount);
      const payment_date = typeof body.payment_date === "string" ? body.payment_date : "";
      const payment_method = typeof body.payment_method === "string" ? body.payment_method : "bank_transfer";
      const payment_reference = typeof body.payment_reference === "string" ? body.payment_reference : "";
      const notes = typeof body.notes === "string" ? body.notes : "";
      if (!invoice_id || !Number.isFinite(amount) || amount <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(payment_date)) {
        return NextResponse.json({ error: "Enter a valid payment amount and payment date." }, { status: 400 });
      }
      const { data, error } = await access.db.rpc("record_supplier_invoice_payment", {
        p_invoice_id: invoice_id,
        p_amount: amount,
        p_payment_date: payment_date,
        p_payment_method: payment_method,
        p_payment_reference: payment_reference,
        p_notes: notes,
        p_recorded_by: "IntentHarbour admin"
      });
      if (error) {
        console.error("Invoice payment recording failed", error);
        return NextResponse.json({ error: error.message || "Could not record payment." }, { status: 400 });
      }
      const paymentResult = Array.isArray(data) ? data[0] : data;
      let notification: { sent: boolean; message: string } = {
        sent: false,
        message: "Payment recorded, but the supplier notification could not be processed."
      };
      try {
        const { data: invoice, error: invoiceError } = await access.db
          .from("supplier_invoices")
          .select("id,invoice_number,supplier_id,supplier_name,supplier_email,invoice_date,due_date,total,amount_paid,balance_due,status,currency")
          .eq("id", invoice_id)
          .single();
        const { data: payment, error: paymentError } = await access.db
          .from("supplier_invoice_payments")
          .select("id,amount,payment_date,payment_method,payment_reference")
          .eq("id", paymentResult?.payment_id)
          .single();
        if (invoiceError || paymentError || !invoice || !payment) {
          notification = { sent: false, message: "Payment recorded, but invoice or payment details could not be loaded for the email." };
        } else {
          const recipient = String(invoice.supplier_email || "").trim();
          if (!recipient || !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(recipient)) {
            notification = { sent: false, message: "Payment recorded, but the supplier has no valid billing email address." };
          } else if (!process.env.RESEND_API_KEY || !process.env.RESEND_FROM_EMAIL) {
            notification = { sent: false, message: "Payment recorded, but email notifications are not configured." };
          } else {
            const { data: emailLog, error: logError } = await access.db
              .from("supplier_invoice_payment_notification_logs")
              .insert({
                payment_id: payment.id,
                invoice_id: invoice.id,
                supplier_id: invoice.supplier_id,
                recipient_email: recipient,
                status: "pending"
              })
              .select("id")
              .single();
            if (logError || !emailLog) {
              notification = { sent: false, message: "Payment recorded, but the notification audit record could not be created." };
            } else {
              try {
                const currency = invoice.currency || "GBP";
                const money = (value: number) => new Intl.NumberFormat("en-GB", { style: "currency", currency }).format(Number(value || 0));
                const dateLabel = (value: string) => new Date(value + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/London" });
                const escapeHtml = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, char => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[char] as string));
                const method = String(payment.payment_method || "other").replace(/_/g, " ");
                const subject = "Payment received for " + invoice.invoice_number + " | IntentHarbour";
                const html = '<div style="background:#f7f6f2;padding:28px 12px;font-family:Arial,sans-serif;color:#24251f;"><div style="max-width:620px;margin:auto;background:#fff;border:1px solid #e8e5df;border-radius:10px;overflow:hidden;"><div style="padding:24px 28px;background:#252b27;color:#fff;font-size:22px;font-weight:bold;">IntentHarbour</div><div style="padding:28px;"><p>Hello ' + escapeHtml(invoice.supplier_name) + ',</p><h2>We have recorded a payment</h2><p>We have recorded a payment against invoice <strong>' + escapeHtml(invoice.invoice_number) + '</strong>.</p><table style="width:100%;border-collapse:collapse;"><tr><td style="padding:9px 0;">Amount received</td><td style="padding:9px 0;text-align:right;font-weight:bold;">' + money(Number(payment.amount)) + '</td></tr><tr><td style="padding:9px 0;">Payment date</td><td style="padding:9px 0;text-align:right;">' + dateLabel(payment.payment_date) + '</td></tr><tr><td style="padding:9px 0;">Payment method</td><td style="padding:9px 0;text-align:right;">' + escapeHtml(method) + '</td></tr>' + (payment.payment_reference ? '<tr><td style="padding:9px 0;">Reference</td><td style="padding:9px 0;text-align:right;">' + escapeHtml(payment.payment_reference) + '</td></tr>' : '') + '<tr><td style="padding:9px 0;">Invoice total</td><td style="padding:9px 0;text-align:right;">' + money(Number(invoice.total)) + '</td></tr><tr><td style="padding:9px 0;">Total paid to date</td><td style="padding:9px 0;text-align:right;">' + money(Number(invoice.amount_paid)) + '</td></tr><tr><td style="padding:9px 0;font-weight:bold;">Remaining balance</td><td style="padding:9px 0;text-align:right;font-weight:bold;">' + money(Number(invoice.balance_due)) + '</td></tr></table><p>Invoice status: <strong>' + escapeHtml(String(invoice.status).toUpperCase()) + '</strong></p><p>Kind regards,<br><strong>IntentHarbour</strong></p></div></div></div>';
                const response = await fetch("https://api.resend.com/emails", {
                  method: "POST",
                  headers: { Authorization: "Bearer " + process.env.RESEND_API_KEY, "Content-Type": "application/json" },
                  body: JSON.stringify({ from: process.env.RESEND_FROM_EMAIL, to: [recipient], subject, html })
                });
                const result = await response.json().catch(() => ({}));
                if (!response.ok) {
                  const message = typeof result.message === "string" ? result.message : "Email provider rejected the request (HTTP " + response.status + ").";
                  await access.db.from("supplier_invoice_payment_notification_logs").update({ status: "failed", error_message: message }).eq("id", emailLog.id);
                  notification = { sent: false, message: "Payment recorded, but supplier email failed: " + message };
                } else {
                  await access.db.from("supplier_invoice_payment_notification_logs").update({ status: "sent", provider_message_id: result.id || null, sent_at: new Date().toISOString() }).eq("id", emailLog.id);
                  notification = { sent: true, message: "Payment recorded and confirmation emailed to " + recipient + "." };
                }
              } catch (emailError) {
                const message = emailError instanceof Error ? emailError.message : "Unexpected email error.";
                await access.db.from("supplier_invoice_payment_notification_logs").update({ status: "failed", error_message: message }).eq("id", emailLog.id);
                notification = { sent: false, message: "Payment recorded, but the supplier confirmation email could not be sent." };
                console.error("Supplier payment notification failed", emailError);
              }
            }
          }
        }
      } catch (notificationError) {
        console.error("Supplier payment notification processing failed", notificationError);
        notification = { sent: false, message: "Payment recorded, but supplier email notification processing failed." };
      }
      return NextResponse.json({
        payment: paymentResult,
        message: notification.message,
        notification
      });
    }
    const supplier_id = typeof body.supplier_id === "string" ? body.supplier_id : "";
    const due_date = typeof body.due_date === "string" ? body.due_date : "";
    if (!supplier_id || !/^\d{4}-\d{2}-\d{2}$/.test(due_date)) {
      return NextResponse.json({ error: "Choose a supplier and a valid invoice due date." }, { status: 400 });
    }
    const { data, error } = await access.db.rpc("create_supplier_invoice", { p_supplier_id: supplier_id, p_due_date: due_date });
    if (error) {
      console.error("Invoice creation failed", error);
      return NextResponse.json({ error: error.message || "Could not create invoice." }, { status: 400 });
    }
    return NextResponse.json({ invoice_id: data, message: "Draft invoice created." });
  } catch (error) {
    console.error("Invoice creation request failed", error);
    return NextResponse.json({ error: "Could not create supplier invoice." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const access = await getAdmin(request);
    if ("response" in access) return access.response;
    const body = await request.json();
    const id = typeof body.id === "string" ? body.id : "";
    const status = typeof body.status === "string" ? body.status : "";
    if (!id || !["issued", "paid", "overdue", "void"].includes(status)) {
      return NextResponse.json({ error: "Choose a valid next invoice status." }, { status: 400 });
    }

    const { data: current, error: readError } = await access.db
      .from("supplier_invoices")
      .select("id,invoice_number,status,supplier_id,supplier_name,supplier_email,invoice_date,due_date,total,currency,supplier_invoice_items(*)")
      .eq("id", id)
      .single();
    if (readError || !current) return NextResponse.json({ error: "Invoice not found." }, { status: 404 });

    const allowed: Record<string, string[]> = {
      draft: ["issued", "void"],
      issued: ["paid", "overdue"],
      overdue: ["paid"],
      paid: [],
      void: []
    };
    if (current.status === status) return NextResponse.json({ invoice: current });
    if (!(allowed[current.status] || []).includes(status)) {
      return NextResponse.json({
        error: `Invoice ${current.invoice_number} cannot move from ${current.status} to ${status}. Invoice statuses cannot be moved backwards.`
      }, { status: 409 });
    }

    const now = new Date().toISOString();
    if (status === "issued" || status === "paid") {
      const entryStatus = status === "issued" ? "invoiced" : "paid";
      const { error: entryError } = await access.db
        .from("supplier_revenue_entries")
        .update({ entry_status: entryStatus, updated_at: now })
        .eq("invoice_id", id)
        .neq("entry_status", "void");
      if (entryError) throw entryError;
    } else if (status === "void") {
      const { error: entryError } = await access.db
        .from("supplier_revenue_entries")
        .update({ invoice_id: null, entry_status: "pending", updated_at: now })
        .eq("invoice_id", id);
      if (entryError) throw entryError;
    }

    const updates: Record<string, any> = { status, updated_at: now };
    if (status === "issued") updates.issued_at = now;
    if (status === "paid") updates.paid_at = now;
    const { data, error } = await access.db
      .from("supplier_invoices")
      .update(updates)
      .eq("id", id)
      .eq("status", current.status)
      .select("id,status,issued_at,paid_at,updated_at")
      .single();
    if (error) throw error;

    let notification: { sent: boolean; message: string } | null = null;
    if (status === "issued" && current.status === "draft") {
      const recipient = String(current.supplier_email || "").trim();
      if (!recipient || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
        notification = { sent: false, message: "Invoice issued, but the supplier has no valid billing email address." };
      } else if (!process.env.RESEND_API_KEY || !process.env.RESEND_FROM_EMAIL) {
        notification = { sent: false, message: "Invoice issued, but email notifications are not configured." };
      } else {
        const { data: alreadySent, error: sentCheckError } = await access.db
          .from("supplier_invoice_email_logs").select("id").eq("invoice_id", id).eq("status", "sent").limit(1);
        if (sentCheckError) throw sentCheckError;
        if (alreadySent?.length) {
          notification = { sent: true, message: "Invoice email was already sent to the supplier." };
        } else {
          const { data: emailLog, error: logError } = await access.db
            .from("supplier_invoice_email_logs")
            .insert({ invoice_id: id, recipient_email: recipient, status: "pending" })
            .select("id").single();
          if (logError || !emailLog) {
            notification = { sent: false, message: "Invoice issued, but the email audit record could not be created." };
          } else {
            try {
              const currency = current.currency || "GBP";
              const money = (amount: number) => new Intl.NumberFormat("en-GB", { style: "currency", currency }).format(Number(amount || 0));
              const dateLabel = (value: string) => new Date(value + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/London" });
              const escapeHtml = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, char => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[char] as string));
              const rows = (current.supplier_invoice_items || []).map((item: any) => '<tr><td style="padding:10px 8px;border-bottom:1px solid #e8e5df;">' + escapeHtml(item.description) + '</td><td style="padding:10px 8px;text-align:right;border-bottom:1px solid #e8e5df;">' + money(Number(item.line_total)) + '</td></tr>').join("");
              const subject = "IntentHarbour invoice " + current.invoice_number;
              const html = '<div style="background:#f7f6f2;padding:28px 12px;font-family:Arial,sans-serif;color:#24251f;"><div style="max-width:620px;margin:auto;background:#fff;border:1px solid #e8e5df;border-radius:10px;overflow:hidden;"><div style="padding:24px 28px;background:#252b27;color:#fff;font-size:22px;font-weight:bold;">IntentHarbour</div><div style="padding:28px;"><p>Hello ' + escapeHtml(current.supplier_name) + ',</p><h2>Your invoice has been issued</h2><p>Invoice number: <strong>' + escapeHtml(current.invoice_number) + '</strong><br>Invoice date: ' + dateLabel(current.invoice_date) + '<br>Payment due: <strong>' + dateLabel(current.due_date) + '</strong></p><table style="width:100%;border-collapse:collapse;">' + rows + '</table><p style="font-size:20px;font-weight:bold;text-align:right;">Total due: ' + money(Number(current.total)) + '</p><p>Please use the invoice number as your payment reference. Contact IntentHarbour if you need payment instructions.</p><p>Kind regards,<br><strong>IntentHarbour</strong></p></div></div></div>';
              const response = await fetch("https://api.resend.com/emails", {
                method: "POST",
                headers: { Authorization: "Bearer " + process.env.RESEND_API_KEY, "Content-Type": "application/json" },
                body: JSON.stringify({ from: process.env.RESEND_FROM_EMAIL, to: [recipient], subject, html })
              });
              const result = await response.json().catch(() => ({}));
              if (!response.ok) {
                const message = typeof result.message === "string" ? result.message : "Email provider rejected the request (HTTP " + response.status + ").";
                await access.db.from("supplier_invoice_email_logs").update({ status: "failed", error_message: message }).eq("id", emailLog.id);
                notification = { sent: false, message: "Invoice issued, but supplier email failed: " + message };
              } else {
                await access.db.from("supplier_invoice_email_logs").update({ status: "sent", provider_message_id: result.id || null, sent_at: new Date().toISOString() }).eq("id", emailLog.id);
                notification = { sent: true, message: "Invoice issued and emailed to " + recipient + "." };
              }
            } catch (emailError) {
              const message = emailError instanceof Error ? emailError.message : "Unexpected email error.";
              await access.db.from("supplier_invoice_email_logs").update({ status: "failed", error_message: message }).eq("id", emailLog.id);
              notification = { sent: false, message: "Invoice issued, but the supplier email could not be sent." };
              console.error("Automatic invoice notification failed", emailError);
            }
          }
        }
      }
    }
    return NextResponse.json({ invoice: data, notification });
  } catch (error) {
    console.error("Invoice status update failed", error);
    return NextResponse.json({ error: "Could not update invoice status." }, { status: 500 });
  }
}
