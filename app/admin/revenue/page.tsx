"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { RefreshCw, Save, PoundSterling, ReceiptText, Users, TrendingUp } from "lucide-react";

type Supplier = { id: string; company_name: string; email: string; status: string };
type Entry = { id: string; supplier_id: string; lead_id: string | null; lead_label: string | null; entry_type: "qualified_lead" | "monthly_fee"; description: string; amount: number; currency: string; period_start: string | null; period_end: string | null; entry_status: "pending" | "invoiced" | "paid" | "void"; created_at: string; updated_at: string };
type Terms = { id?: string; supplier_id: string; monthly_fee: number; qualified_lead_fee: number; currency: string; billing_start_date: string | null; billing_status: "active" | "paused" | "ended"; billing_notes: string; updated_at?: string };
type Draft = { monthly_fee: string; qualified_lead_fee: string; billing_start_date: string; billing_status: Terms["billing_status"]; billing_notes: string };
type InvoiceEmailLog = { id:string; recipient_email:string; status:"pending"|"sent"|"failed"; error_message:string|null; attempted_at:string; sent_at:string|null };
type InvoicePayment = { id:string; amount:number; payment_date:string; payment_method:string; payment_reference:string|null; notes:string|null; created_at:string };
type PaymentNotificationLog = { id:string; recipient_email:string; status:"pending"|"sent"|"failed"; attempted_at:string; sent_at:string|null; error_message:string|null };
type InvoiceReminderLog = { id:string; recipient_email:string; status:"pending"|"sent"|"failed"; attempted_at:string; sent_at:string|null; error_message:string|null };
type Invoice = { id:string; invoice_number:string; supplier_id:string; supplier_name:string; supplier_email:string|null; invoice_date:string; due_date:string; total:number; amount_paid:number; balance_due:number; status:"draft"|"issued"|"paid"|"overdue"|"void"; supplier_invoice_items:{id:string;description:string;quantity:number;unit_amount:number;line_total:number}[]; supplier_invoice_email_logs?:InvoiceEmailLog[]; supplier_invoice_payments?:InvoicePayment[]; supplier_invoice_payment_notification_logs?:PaymentNotificationLog[]; supplier_invoice_reminder_logs?:InvoiceReminderLog[] };
type PaymentDraft = { amount:string; payment_date:string; payment_method:string; payment_reference:string; notes:string };
let client: SupabaseClient | null = null;
function supabase() {
  if (!client) {
    const raw = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!raw || !key) throw new Error("Supabase is not configured.");
    const url = new URL(raw); url.pathname = url.pathname.replace(/(?:\/rest\/v1)+\/?$/, "").replace(/\/+$/, "");
    client = createClient(url.toString().replace(/\/$/, ""), key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  }
  return client;
}
const money = (amount: number) => new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(Number(amount || 0));
const statusLabel: Record<string,string> = { pending: "Pending", invoiced: "Invoiced", paid: "Paid", void: "Void" };

export default function RevenuePage() {
  const [token,setToken] = useState(""), [email,setEmail] = useState("");
  const [entries,setEntries] = useState<Entry[]>([]), [terms,setTerms] = useState<Terms[]>([]), [suppliers,setSuppliers] = useState<Supplier[]>([]);
  const [invoices,setInvoices] = useState<Invoice[]>([]), [invoiceSupplier,setInvoiceSupplier] = useState(""), [invoiceDueDate,setInvoiceDueDate] = useState(""), [printingInvoiceId,setPrintingInvoiceId] = useState("");
  const [drafts,setDrafts] = useState<Record<string,Draft>>({});
  const [paymentDrafts,setPaymentDrafts] = useState<Record<string,PaymentDraft>>({});
  const [loading,setLoading] = useState(true), [saving,setSaving] = useState(""), [error,setError] = useState(""), [notice,setNotice] = useState("");
  const [filter,setFilter] = useState("all"), [search,setSearch] = useState("");
  const request = useCallback(async (init: RequestInit = {}, endpoint = "/api/admin/revenue") => {
    const response = await fetch(endpoint, { ...init, headers: { "Content-Type": "application/json", Authorization: "Bearer " + token, ...(init.headers || {}) }, cache: "no-store" });
    const raw = await response.text();
    let result: any = {};
    if (raw) {
      try { result = JSON.parse(raw); }
      catch { throw new Error("The server returned an unexpected response (HTTP " + response.status + "). Please check the Vercel deployment logs."); }
    }
    if (!response.ok) throw new Error(result.error || "Revenue request failed (HTTP " + response.status + ").");
    return result;
  }, [token]);
  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true); setError("");
    try {
      const [data, invoiceData] = await Promise.all([
        request(),
        request({}, "/api/admin/invoices")
      ]);
      setEntries(data.entries || []); setTerms(data.terms || []); setSuppliers(data.suppliers || []);
      setInvoices(invoiceData.invoices || []);
      const next: Record<string,Draft> = {};
      for (const s of data.suppliers || []) {
        const t = (data.terms || []).find((x: Terms) => x.supplier_id === s.id);
        next[s.id] = { monthly_fee: String(t?.monthly_fee ?? 0), qualified_lead_fee: String(t?.qualified_lead_fee ?? 0), billing_start_date: t?.billing_start_date || "", billing_status: t?.billing_status || "active", billing_notes: t?.billing_notes || "" };
      }
      setDrafts(next);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not load revenue data."); }
    finally { setLoading(false); }
  }, [request,token]);
  useEffect(() => {
    let active = true; let subscription: { unsubscribe: () => void } | undefined;
    try {
      const c = supabase();
      c.auth.getSession().then(({data,error:sessionError}) => {
        if (!active) return;
        if (sessionError) { setError(sessionError.message); setLoading(false); return; }
        if (data.session) { setToken(data.session.access_token); setEmail(data.session.user.email || ""); } else setLoading(false);
      }).catch(e => { if (active) { setError(e instanceof Error ? e.message : "Unable to check session."); setLoading(false); } });
      const {data:listener} = c.auth.onAuthStateChange((_event,s) => { if (!active) return; setToken(s?.access_token || ""); setEmail(s?.user.email || ""); if (!s) setLoading(false); });
      subscription = listener.subscription;
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to initialise admin session."); setLoading(false); }
    return () => { active = false; subscription?.unsubscribe(); };
  }, []);
  useEffect(() => { if (token) void load(); }, [token,load]);
  const supplierName = (id: string) => suppliers.find(s => s.id === id)?.company_name || "Unknown supplier";
  const activeEntries = entries.filter(e => e.entry_status !== "void");
  const totals = useMemo(() => ({
    pending: activeEntries.filter(e => e.entry_status === "pending").reduce((n,e) => n + Number(e.amount),0),
    invoiced: activeEntries.filter(e => e.entry_status === "invoiced").reduce((n,e) => n + Number(e.amount),0),
    paid: activeEntries.filter(e => e.entry_status === "paid").reduce((n,e) => n + Number(e.amount),0),
    recorded: activeEntries.reduce((n,e) => n + Number(e.amount),0)
  }), [entries]);
  const visible = entries.filter(e => (filter === "all" || e.entry_status === filter) && (!search.trim() || [supplierName(e.supplier_id),e.description,e.lead_label || "",e.entry_type].join(" ").toLowerCase().includes(search.trim().toLowerCase())));
  async function saveTerms(supplierId: string) {
    const d = drafts[supplierId]; if (!d) return;
    setSaving("terms:"+supplierId); setError(""); setNotice("");
    try {
      await request({ method: "PATCH", body: JSON.stringify({ action: "commercial_terms", supplier_id: supplierId, monthly_fee: d.monthly_fee, qualified_lead_fee: d.qualified_lead_fee, billing_start_date: d.billing_start_date, billing_status: d.billing_status, billing_notes: d.billing_notes }) });
      setNotice("Commercial terms saved for " + supplierName(supplierId) + ".");
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not save commercial terms."); }
    finally { setSaving(""); }
  }
  async function generateMonthlyFees() {
    setSaving("monthly"); setError(""); setNotice("");
    try {
      const result = await request({ method: "POST", body: JSON.stringify({ action: "generate_monthly_fees" }) }, "/api/admin/monthly-revenue");
      setNotice(result.created
        ? result.created + " monthly fee entr" + (result.created === 1 ? "y" : "ies") + " created. " + result.skipped + " already existed and were skipped."
        : "No new monthly fee entries were needed. " + result.skipped + " existing entries were skipped.");
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not generate monthly fees."); }
    finally { setSaving(""); }
  }
  async function createInvoice() {
    if (!invoiceSupplier || !invoiceDueDate) { setError("Choose a supplier and invoice due date."); return; }
    setSaving("invoice"); setError(""); setNotice("");
    try {
      const result = await request({ method:"POST", body:JSON.stringify({ supplier_id:invoiceSupplier, due_date:invoiceDueDate }) }, "/api/admin/invoices");
      setNotice("Draft invoice " + result.invoice_id + " created. Open the invoice list below to review it.");
      setInvoiceSupplier("");
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not create invoice."); }
    finally { setSaving(""); }
  }
  function printInvoice(invoiceId: string) {
    setPrintingInvoiceId(invoiceId);
    const clearPrintState = () => {
      setPrintingInvoiceId("");
      window.removeEventListener("afterprint", clearPrintState);
    };
    window.addEventListener("afterprint", clearPrintState);
    window.setTimeout(() => window.print(), 150);
  }
  async function emailInvoice(invoice: Invoice) {
    setSaving("email:" + invoice.id);
    setError("");
    setNotice("");
    try {
      const result = await request(
        { method: "POST", body: JSON.stringify({ invoice_id: invoice.id }) },
        "/api/admin/invoices/email"
      );
      setNotice(result.message || (invoice.invoice_number + " emailed successfully."));
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not email invoice.");
    } finally {
      setSaving("");
    }
  }
  async function sendInvoiceReminder(invoice: Invoice) {
    setSaving("reminder:" + invoice.id); setError(""); setNotice("");
    try {
      const result = await request(
        { method: "POST", body: JSON.stringify({ invoice_id: invoice.id }) },
        "/api/admin/invoice-reminders"
      );
      setNotice(result.message || (invoice.invoice_number + " reminder processed."));
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send payment reminder.");
    } finally {
      setSaving("");
    }
  }
  async function recordInvoicePayment(invoice: Invoice) {
    const draft = paymentDrafts[invoice.id] || {
      amount: String(Number(invoice.balance_due || 0).toFixed(2)),
      payment_date: new Date().toISOString().slice(0, 10),
      payment_method: "bank_transfer",
      payment_reference: "",
      notes: ""
    };
    setSaving("payment:" + invoice.id); setError(""); setNotice("");
    try {
      const result = await request({
        method: "POST",
        body: JSON.stringify({
          action: "record_payment",
          invoice_id: invoice.id,
          amount: draft.amount,
          payment_date: draft.payment_date,
          payment_method: draft.payment_method,
          payment_reference: draft.payment_reference,
          notes: draft.notes
        })
      }, "/api/admin/invoices");
      setNotice(result.message || "Payment recorded.");
      setPaymentDrafts(items => ({ ...items, [invoice.id]: { ...draft, amount: "" } }));
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not record invoice payment.");
    } finally {
      setSaving("");
    }
  }
  async function changeInvoiceStatus(invoice: Invoice, status: Invoice["status"]) {
    setSaving("invoice:"+invoice.id); setError(""); setNotice("");
    try {
      const result = await request({ method:"PATCH", body:JSON.stringify({ id:invoice.id, status }) }, "/api/admin/invoices");
      setNotice(result.notification?.message || (invoice.invoice_number + " updated to " + status + "."));
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not update invoice."); }
    finally { setSaving(""); }
  }
  async function changeStatus(entry: Entry, status: Entry["entry_status"]) {
    setSaving("entry:"+entry.id); setError(""); setNotice("");
    try {
      await request({ method: "PATCH", body: JSON.stringify({ action: "entry_status", id: entry.id, entry_status: status }) });
      setEntries(items => items.map(x => x.id === entry.id ? { ...x, entry_status: status, updated_at: new Date().toISOString() } : x));
      setNotice("Revenue entry status updated.");
    } catch (e) { setError(e instanceof Error ? e.message : "Could not update entry."); }
    finally { setSaving(""); }
  }
  if (!token) return <main className="admin-login-shell"><div className="admin-login-card"><div className="admin-brand-mark">ih</div><div className="admin-eyebrow">INTENTHARBOUR HQ</div><h1>Sign in required</h1><p>Sign in to the main admin dashboard first.</p><a className="admin-primary website-login-link" href="/admin">Go to admin sign in</a></div></main>;
  return <main className="admin-shell">
    <header className="admin-topbar"><a href="/admin" className="admin-brand"><span className="admin-brand-mark">ih</span><span>intent<span>harbour</span><small>HQ / REVENUE MANAGEMENT</small></span></a><div className="admin-user"><span>{email}</span><a className="website-nav-link" href="/admin">HQ dashboard</a><button onClick={async()=>{await supabase().auth.signOut();window.location.href="/admin";}}>Sign out</button></div></header>
    <section className="admin-content website-content">
      <div className="admin-page-heading"><div><div className="admin-eyebrow">COMMERCIAL PERFORMANCE</div><h1>Revenue management</h1><p>Manage supplier fees and track qualified-lead charges across your portfolio.</p></div><div className="revenue-heading-actions"><button className="admin-refresh" onClick={()=>void generateMonthlyFees()} disabled={!!saving || loading}><PoundSterling size={15}/>{saving==="monthly"?"Generating…":"Generate this month's fees"}</button><button className="admin-refresh" onClick={()=>void load()} disabled={loading}><RefreshCw size={15}/> Refresh</button></div></div>
      {error && <div className="admin-error admin-banner" role="alert">{error}</div>}{notice && <div className="admin-notice">{notice}</div>}
      <div className="revenue-stats">
        <div><span><ReceiptText size={15}/> Pending</span><b>{money(totals.pending)}</b><small>Awaiting invoicing or payment</small></div>
        <div><span><TrendingUp size={15}/> Invoiced</span><b>{money(totals.invoiced)}</b><small>Invoices issued, not yet paid</small></div>
        <div><span><PoundSterling size={15}/> Paid</span><b>{money(totals.paid)}</b><small>Payments recorded as received</small></div>
        <div><span><Users size={15}/> Total recorded</span><b>{money(totals.recorded)}</b><small>Excludes void entries</small></div>
      </div>
      <div className="revenue-section-heading"><div><div className="admin-eyebrow">SUPPLIER BILLING</div><h2>Commercial terms</h2><p>Set the monthly website fee and the fee for each supplier-accepted genuine lead.</p></div></div>
      {loading ? <div className="admin-empty"><RefreshCw className="spin" size={20}/> Loading revenue…</div> : suppliers.length === 0 ? <div className="website-empty"><h2>No suppliers found</h2><p>Add suppliers before setting commercial terms.</p></div> :
        <div className="revenue-supplier-grid">{suppliers.map(s => {
          const d = drafts[s.id] || { monthly_fee:"0",qualified_lead_fee:"0",billing_start_date:"",billing_status:"active" as const,billing_notes:"" };
          const configured = terms.find(t => t.supplier_id === s.id);
          return <article className="revenue-supplier-card" key={s.id}>
            <div className="revenue-supplier-head"><div><h3>{s.company_name}</h3><small>{s.email}</small></div><span className={"admin-status "+(d.billing_status==="active"?"status-qualified":"status-closed")}>{configured ? d.billing_status : "Not configured"}</span></div>
            <div className="revenue-fee-fields">
              <label>Monthly website fee (£)<input type="number" min="0" step="0.01" value={d.monthly_fee} onChange={e=>setDrafts(x=>({...x,[s.id]:{...d,monthly_fee:e.target.value}}))}/></label>
              <label>Qualified lead fee (£)<input type="number" min="0" step="0.01" value={d.qualified_lead_fee} onChange={e=>setDrafts(x=>({...x,[s.id]:{...d,qualified_lead_fee:e.target.value}}))}/></label>
              <label>Billing start date<input type="date" value={d.billing_start_date} onChange={e=>setDrafts(x=>({...x,[s.id]:{...d,billing_start_date:e.target.value}}))}/></label>
              <label>Billing status<select value={d.billing_status} onChange={e=>setDrafts(x=>({...x,[s.id]:{...d,billing_status:e.target.value as Terms["billing_status"]}}))}><option value="active">Active</option><option value="paused">Paused</option><option value="ended">Ended</option></select></label>
              <label className="revenue-notes">Billing notes<input value={d.billing_notes} onChange={e=>setDrafts(x=>({...x,[s.id]:{...d,billing_notes:e.target.value}}))} placeholder="Optional internal notes"/></label>
            </div>
            <div className="revenue-card-footer"><small>{configured ? "Terms last saved " + new Date(configured.updated_at || "").toLocaleDateString("en-GB") : "No commercial terms saved yet"}</small><button className="admin-primary" disabled={saving==="terms:"+s.id} onClick={()=>void saveTerms(s.id)}><Save size={14}/>{saving==="terms:"+s.id?"Saving…":"Save terms"}</button></div>
          </article>;
        })}</div>}
      <div className="revenue-section-heading"><div><div className="admin-eyebrow">INVOICING</div><h2>Supplier invoices</h2><p>Turn a supplier's pending charges into a numbered draft invoice.</p></div></div>
      <div className="invoice-create-panel">
        <label>Supplier<select value={invoiceSupplier} onChange={e=>setInvoiceSupplier(e.target.value)}><option value="">Choose supplier</option>{suppliers.map(s=><option key={s.id} value={s.id}>{s.company_name}</option>)}</select></label>
        <label>Payment due date<input type="date" value={invoiceDueDate} min={new Date().toISOString().slice(0,10)} onChange={e=>setInvoiceDueDate(e.target.value)}/></label>
        <button className="admin-primary" disabled={saving==="invoice" || !invoiceSupplier || !invoiceDueDate} onClick={()=>void createInvoice()}>{saving==="invoice"?"Creating…":"Create draft invoice"}</button>
      </div>
      <div className="invoice-list">
        {invoices.length===0 ? <div className="website-empty"><h2>No invoices created yet</h2><p>Choose a supplier with pending charges to create the first invoice.</p></div> : invoices.map(inv=><article className={"invoice-card"+(printingInvoiceId===inv.id?" printing":"")} key={inv.id}>
          <div className="invoice-print-brand"><span className="admin-brand-mark">ih</span><div><b>IntentHarbour</b><small>SUPPLIER INVOICE</small></div></div>
          <div className="invoice-card-main"><div><span className="admin-eyebrow">INVOICE TO</span><h3>{inv.supplier_name}</h3><p>{inv.supplier_email || ""}</p></div><strong>{money(Number(inv.total))}</strong></div>
          <div className="invoice-meta-grid"><div><small>INVOICE NUMBER</small><b>{inv.invoice_number}</b></div><div><small>INVOICE DATE</small><b>{new Date(inv.invoice_date+"T00:00:00").toLocaleDateString("en-GB")}</b></div><div><small>PAYMENT DUE</small><b>{new Date(inv.due_date+"T00:00:00").toLocaleDateString("en-GB")}</b></div><div><small>STATUS</small><b>{inv.status.toUpperCase()}</b></div></div>
          <div className="invoice-items"><div className="invoice-items-heading"><span>Description</span><b>Amount</b></div>{(inv.supplier_invoice_items||[]).map(item=><div key={item.id}><span>{item.description}</span><b>{money(Number(item.line_total))}</b></div>)}</div>
          <div className="invoice-total-row"><span>Invoice total</span><b>{money(Number(inv.total))}</b></div>
          <div className="invoice-total-row"><span>Payments received</span><b>{money(Number(inv.amount_paid || 0))}</b></div>
          <div className="invoice-total-row"><span>Outstanding balance</span><b>{money(Number(inv.balance_due ?? (Number(inv.total) - Number(inv.amount_paid || 0))))}</b></div>
          {(inv.supplier_invoice_email_logs||[]).some(log=>log.status==="sent") && <p className="invoice-paid-note">Email sent to {(inv.supplier_invoice_email_logs||[]).find(log=>log.status==="sent")?.recipient_email} on {new Date((inv.supplier_invoice_email_logs||[]).find(log=>log.status==="sent")?.sent_at || "").toLocaleString("en-GB")}.</p>}
          {(inv.supplier_invoice_email_logs||[]).some(log=>log.status==="failed") && !(inv.supplier_invoice_email_logs||[]).some(log=>log.status==="sent") && <p className="invoice-paid-note">Previous email attempt failed. You can retry after checking the email configuration.</p>}
          {(inv.supplier_invoice_reminder_logs||[]).length > 0 && <div className="invoice-paid-note"><strong>Payment reminder history</strong>{(inv.supplier_invoice_reminder_logs||[]).slice().sort((a,b)=>new Date(b.attempted_at).getTime()-new Date(a.attempted_at).getTime()).map(log=><p key={log.id}>{new Date(log.attempted_at).toLocaleString("en-GB")} · {log.status.toUpperCase()} · {log.recipient_email}{log.error_message ? " · " + log.error_message : ""}</p>)}</div>}
          {(inv.supplier_invoice_payments||[]).length > 0 && <div className="invoice-paid-note"><strong>Payment history</strong>{(inv.supplier_invoice_payments||[]).map(payment=><p key={payment.id}>{new Date(payment.payment_date+"T00:00:00").toLocaleDateString("en-GB")} · {money(Number(payment.amount))} · {payment.payment_method.replace("_"," ")}{payment.payment_reference ? " · Ref: "+payment.payment_reference : ""}</p>)}</div>}
          {(inv.supplier_invoice_payment_notification_logs||[]).length > 0 && <div className="invoice-paid-note"><strong>Payment email notifications</strong>{(inv.supplier_invoice_payment_notification_logs||[]).slice().sort((a,b)=>new Date(b.attempted_at).getTime()-new Date(a.attempted_at).getTime()).map(log=><p key={log.id}>{new Date(log.attempted_at).toLocaleString("en-GB")} · {log.status.toUpperCase()} · {log.recipient_email}{log.error_message ? " · "+log.error_message : ""}</p>)}</div>}
          {["issued","overdue"].includes(inv.status) && Number(inv.balance_due ?? (Number(inv.total) - Number(inv.amount_paid || 0))) > 0 && <div className="invoice-create-panel no-print">
            <h4>Record a payment</h4>
            <label>Amount received (£)<input type="number" min="0.01" max={Number(inv.balance_due ?? (Number(inv.total) - Number(inv.amount_paid || 0)))} step="0.01" value={paymentDrafts[inv.id]?.amount ?? String(Number(inv.balance_due ?? (Number(inv.total) - Number(inv.amount_paid || 0))).toFixed(2))} onChange={e=>setPaymentDrafts(items=>({...items,[inv.id]:{amount:e.target.value,payment_date:items[inv.id]?.payment_date || new Date().toISOString().slice(0,10),payment_method:items[inv.id]?.payment_method || "bank_transfer",payment_reference:items[inv.id]?.payment_reference || "",notes:items[inv.id]?.notes || ""}}))}/></label>
            <label>Payment date<input type="date" value={paymentDrafts[inv.id]?.payment_date || new Date().toISOString().slice(0,10)} onChange={e=>setPaymentDrafts(items=>({...items,[inv.id]:{amount:items[inv.id]?.amount || String(Number(inv.balance_due).toFixed(2)),payment_date:e.target.value,payment_method:items[inv.id]?.payment_method || "bank_transfer",payment_reference:items[inv.id]?.payment_reference || "",notes:items[inv.id]?.notes || ""}}))}/></label>
            <label>Payment method<select value={paymentDrafts[inv.id]?.payment_method || "bank_transfer"} onChange={e=>setPaymentDrafts(items=>({...items,[inv.id]:{amount:items[inv.id]?.amount || String(Number(inv.balance_due).toFixed(2)),payment_date:items[inv.id]?.payment_date || new Date().toISOString().slice(0,10),payment_method:e.target.value,payment_reference:items[inv.id]?.payment_reference || "",notes:items[inv.id]?.notes || ""}}))}><option value="bank_transfer">Bank transfer</option><option value="card">Card</option><option value="direct_debit">Direct debit</option><option value="cash">Cash</option><option value="other">Other</option></select></label>
            <label>Payment reference (optional)<input value={paymentDrafts[inv.id]?.payment_reference || ""} onChange={e=>setPaymentDrafts(items=>({...items,[inv.id]:{amount:items[inv.id]?.amount || String(Number(inv.balance_due).toFixed(2)),payment_date:items[inv.id]?.payment_date || new Date().toISOString().slice(0,10),payment_method:items[inv.id]?.payment_method || "bank_transfer",payment_reference:e.target.value,notes:items[inv.id]?.notes || ""}}))}/></label>
            <button className="admin-primary" disabled={saving==="payment:"+inv.id || !Number(paymentDrafts[inv.id]?.amount ?? inv.balance_due)} onClick={()=>void recordInvoicePayment(inv)}>{saving==="payment:"+inv.id?"Saving payment…":"Record payment"}</button>
          </div>}
          <div className="invoice-card-footer no-print"><span className={"revenue-status revenue-status-"+(inv.status==="issued"?"invoiced":inv.status==="overdue"?"pending":inv.status==="paid"?"paid":"void")}>{inv.status.toUpperCase()}</span><div>
            {inv.status==="draft" && <><button className="admin-refresh" disabled={saving==="invoice:"+inv.id} onClick={()=>void changeInvoiceStatus(inv,"issued")}>Issue invoice</button><button className="admin-refresh" disabled={saving==="invoice:"+inv.id} onClick={()=>void changeInvoiceStatus(inv,"void")}>Void draft</button></>}
            {inv.status==="issued" && <button className="admin-refresh" disabled={saving==="invoice:"+inv.id} onClick={()=>void changeInvoiceStatus(inv,"overdue")}>Mark overdue</button>}
            {inv.status==="overdue" && Number(inv.balance_due ?? (Number(inv.total)-Number(inv.amount_paid||0))) > 0 && <button className="admin-primary invoice-action-primary" disabled={saving==="reminder:"+inv.id || !inv.supplier_email} onClick={()=>void sendInvoiceReminder(inv)}>{saving==="reminder:"+inv.id?"Sending reminder…":"Send payment reminder"}</button>}
            
            {["issued","overdue"].includes(inv.status) && !(inv.supplier_invoice_email_logs||[]).some(log=>log.status==="sent") && <button className="admin-primary invoice-action-primary" disabled={saving==="email:"+inv.id || !inv.supplier_email} onClick={()=>void emailInvoice(inv)}>{saving==="email:"+inv.id?"Sending…":"Email invoice"}</button>}
            <button className="admin-refresh" onClick={()=>printInvoice(inv.id)}>Print invoice</button>
          </div></div>
        </article>)}
      </div>
      <div className="revenue-section-heading revenue-ledger-heading"><div><div className="admin-eyebrow">REVENUE LEDGER</div><h2>Charges and payment status</h2><p>Each accepted qualified lead appears here with its recorded fee. Update the status as it moves through billing.</p></div></div>
      <div className="revenue-ledger-tools"><div className="admin-search"><input aria-label="Search revenue entries" placeholder="Search supplier or lead" value={search} onChange={e=>setSearch(e.target.value)}/></div><select value={filter} onChange={e=>setFilter(e.target.value)} aria-label="Filter by payment status"><option value="all">All statuses</option><option value="pending">Pending</option><option value="invoiced">Invoiced</option><option value="paid">Paid</option><option value="void">Void</option></select></div>
      {loading ? <div className="admin-empty">Loading ledger…</div> : visible.length === 0 ? <div className="website-empty"><h2>No revenue entries found</h2><p>When a supplier accepts a genuine and usable lead, its qualified-lead fee will appear here if active terms are configured.</p></div> :
        <div className="revenue-table-wrap"><table className="revenue-table"><thead><tr><th>Date</th><th>Supplier</th><th>Charge</th><th>Lead</th><th>Amount</th><th>Status</th></tr></thead><tbody>{visible.map(e=><tr key={e.id}><td>{new Date(e.created_at).toLocaleDateString("en-GB")}</td><td><strong>{supplierName(e.supplier_id)}</strong></td><td>{e.entry_type==="qualified_lead"?"Qualified lead":"Monthly fee"}<small>{e.description}</small></td><td>{e.lead_label || "Monthly billing period"}</td><td className="revenue-amount">{money(e.amount)}</td><td><select className={"revenue-status revenue-status-"+e.entry_status} value={e.entry_status} disabled={saving==="entry:"+e.id} onChange={ev=>void changeStatus(e,ev.target.value as Entry["entry_status"])}>{Object.entries(statusLabel).map(([v,label])=><option key={v} value={v}>{label}</option>)}</select></td></tr>)}</tbody></table></div>}
      <div className="revenue-footnote">Monthly fee entries are generated automatically each day for suppliers with active billing terms, a billing start date reached, and a fee above £0. The generation is duplicate-protected, so each supplier receives at most one monthly entry per calendar month. You can also use “Generate this month's fees” to run it immediately. Entries are pending charges, not proof of payment. Invoices can be issued and payment receipt recorded here. Payment recording updates the ledger but does not collect money automatically.</div>
    </section>
    <footer className="admin-footer"><span>IntentHarbour HQ</span><span>Revenue management</span></footer>
  </main>;
}
