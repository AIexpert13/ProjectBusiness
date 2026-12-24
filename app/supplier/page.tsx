"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { LogOut, RefreshCw, ClipboardList, Mail, Phone, MapPin, Save, BadgeCheck } from "lucide-react";

type Lead = {
  id: string;
  customer_name?: string | null;
  business_name?: string | null;
  email?: string | null;
  phone?: string | null;
  service_required?: string | null;
  job_description?: string | null;
  location?: string | null;
  postcode?: string | null;
  message?: string | null;
  status?: string | null;
  created_at?: string | null;
};
type Tracking = { status: string; supplier_note: string | null; updated_at: string; supplier_accepted: boolean; accepted_at: string | null; acceptance_note: string | null };
type PortalData = { supplier: { company_name: string; contact_name: string }; leads: Lead[]; tracking: Record<string, Tracking> };
type AccountData = { supplier: any; terms: any; entries: any[]; invoices: any[] };

let supabaseClient: SupabaseClient | null = null;
function getSupabase() {
  if (!supabaseClient) {
    const raw = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!raw || !key) throw new Error("Sign-in is not configured.");
    const url = new URL(raw);
    url.pathname = url.pathname.replace(/(?:\/rest\/v1)+\/?$/, "").replace(/\/+$/, "");
    supabaseClient = createClient(url.toString().replace(/\/$/, ""), key, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
  }
  return supabaseClient;
}

export default function SupplierPortalPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [sessionToken, setSessionToken] = useState("");
  const [data, setData] = useState<PortalData | null>(null);
  const [account, setAccount] = useState<AccountData | null>(null);
  const [accountDraft, setAccountDraft] = useState({ contact_name: "", phone: "", website_url: "" });
  const [savingAccount, setSavingAccount] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [trackingDrafts, setTrackingDrafts] = useState<Record<string, { status: string; note: string }>>({});
  const [savingLead, setSavingLead] = useState("");
  const [acceptanceNotes, setAcceptanceNotes] = useState<Record<string, string>>({});
  const [acceptingLead, setAcceptingLead] = useState("");

  const loadPortal = useCallback(async (token: string) => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/supplier/portal", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store"
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not load supplier portal.");
      setData(result);
      setTrackingDrafts(Object.fromEntries((result.leads || []).map((lead: Lead) => [lead.id, { status: result.tracking?.[lead.id]?.status || "received", note: result.tracking?.[lead.id]?.supplier_note || "" }])));
      const accountResponse = await fetch("/api/supplier/account", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store"
      });
      const accountResult = await accountResponse.json();
      if (!accountResponse.ok) throw new Error(accountResult.error || "Could not load account and billing details.");
      setAccount(accountResult);
      setAccountDraft({
        contact_name: accountResult.supplier?.contact_name || "",
        phone: accountResult.supplier?.phone || "",
        website_url: accountResult.supplier?.website_url || ""
      });
    } catch (err) {
      setData(null);
      setError(err instanceof Error ? err.message : "Could not load supplier portal.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const client = getSupabase();
    client.auth.getSession().then(({ data: result }) => {
      if (result.session) {
        setSessionToken(result.session.access_token);
        void loadPortal(result.session.access_token);
      } else {
        setLoading(false);
      }
    }).catch(() => {
      setError("Could not check your sign-in session. Please refresh the page.");
      setLoading(false);
    });
    const { data: listener } = client.auth.onAuthStateChange((_event, session) => {
      const token = session?.access_token || "";
      setSessionToken(token);
      if (token) void loadPortal(token);
      else {
        setData(null);
        setLoading(false);
      }
    });
    return () => listener.subscription.unsubscribe();
  }, [loadPortal]);

  async function signIn(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const { data: result, error: authError } = await getSupabase().auth.signInWithPassword({ email: email.trim(), password });
      if (authError) throw authError;
      if (!result.session) throw new Error("Sign-in succeeded but no session was returned.");
      setSessionToken(result.session.access_token);
      await loadPortal(result.session.access_token);
      setPassword("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in.");
    } finally {
      setBusy(false);
    }
  }

  async function saveAccountDetails() {
    setSavingAccount(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/supplier/account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${sessionToken}` },
        body: JSON.stringify(accountDraft)
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not update business details.");
      await loadPortal(sessionToken);
      setNotice("Your business contact details have been updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update business details.");
    } finally { setSavingAccount(false); }
  }

  async function saveProgress(leadId: string) {
    const draft = trackingDrafts[leadId] || { status: "received", note: "" };
    setSavingLead(leadId); setError(""); setNotice("");
    try {
      const response = await fetch("/api/supplier/portal", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${sessionToken}` },
        body: JSON.stringify({ lead_id: leadId, status: draft.status, supplier_note: draft.note })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not update lead progress.");
      setData(current => current ? { ...current, tracking: { ...current.tracking, [leadId]: result.tracking } } : current);
      setNotice("Lead progress updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update lead progress.");
    } finally { setSavingLead(""); }
  }

  async function acceptLead(leadId: string) {
    if (!window.confirm("Please confirm that this enquiry is genuine, usable and worth accepting under your supplier agreement. This may create a charge under your agreed terms.")) return;
    setAcceptingLead(leadId); setError(""); setNotice("");
    try {
      const response = await fetch("/api/supplier/portal", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${sessionToken}` },
        body: JSON.stringify({ action: "accept", lead_id: leadId, acceptance_note: acceptanceNotes[leadId] || "" })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not accept this enquiry.");
      await loadPortal(sessionToken);
      setNotice(result.charge_created
        ? `Enquiry accepted. A pending qualified-lead charge of ${result.currency} ${Number(result.amount).toFixed(2)} has been recorded.`
        : "Enquiry accepted. No lead charge was recorded because no active fee is currently configured for your account.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not accept this enquiry.");
    } finally { setAcceptingLead(""); }
  }

  async function signOut() {
    setBusy(true);
    try {
      await getSupabase().auth.signOut();
      setSessionToken("");
      setData(null);
      setNotice("You have signed out.");
    } catch {
      setError("Could not sign out. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!sessionToken) {
    return (
      <main className="admin-login-shell">
        <form className="admin-login-card" onSubmit={signIn}>
          <div className="admin-brand-mark">ih</div>
          <div className="admin-eyebrow">INTENTHARBOUR PARTNER PORTAL</div>
          <h1>Supplier sign in</h1>
          <p>Sign in to view customer enquiries assigned to your business.</p>
          {error && <div className="admin-error admin-banner" role="alert">{error}</div>}
          <label className="admin-field">Email address<input type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} /></label>
          <label className="admin-field">Password<input type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} /></label>
          <button className="admin-primary" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
          <a className="website-nav-link" href="/">Back to IntentHarbour</a>
        </form>
      </main>
    );
  }

  return (
    <main className="admin-shell">
      <header className="admin-topbar">
        <a href="/" className="admin-brand"><span className="admin-brand-mark">ih</span><span>intent<span>harbour</span><small>SUPPLIER PORTAL</small></span></a>
        <div className="admin-user"><span>{data?.supplier.company_name || "Supplier account"}</span><button onClick={() => void signOut()} disabled={busy}><LogOut size={15}/> Sign out</button></div>
      </header>
      <section className="admin-content website-content">
        <div className="admin-page-heading"><div><div className="admin-eyebrow">PARTNER WORKSPACE</div><h1>Your assigned enquiries</h1><p>Customer enquiries assigned to your business and authorised for sharing.</p></div><button className="admin-refresh" onClick={() => void loadPortal(sessionToken)} disabled={loading}><RefreshCw size={15}/> Refresh</button></div>
        {error && <div className="admin-error admin-banner" role="alert">{error}</div>}
        {notice && <div className="admin-notice">{notice}</div>}
        <div className="admin-stats website-stats"><div><span>Assigned enquiries</span><b>{data?.leads.length ?? 0}</b><small>Shared with your business</small></div><div><span>Company</span><b className="supplier-company-stat">{data?.supplier.company_name || "—"}</b><small>Verified supplier account</small></div></div>
        <section className="supplier-account-section supplier-account-layout">
          <div className="admin-page-heading"><div><div className="admin-eyebrow">ACCOUNT & BILLING</div><h2>Your supplier account</h2><p>View your registered business details, agreed fees, invoices and payment history.</p></div></div>
          {!account ? <div className="admin-empty">Loading account and billing details…</div> : <>
            <div className="website-grid supplier-account-grid">
              <article className="website-card supplier-account-card"><div className="website-card-top"><h3>Business details</h3><span className="admin-status status-qualified">Active</span></div>
                <h2>{account.supplier.company_name || "Supplier"}</h2>
                <label className="admin-field">Contact name<input value={accountDraft.contact_name} onChange={e => setAccountDraft(v => ({ ...v, contact_name: e.target.value }))} maxLength={120} /></label>
                <p><b>Account email:</b> {account.supplier.email || "Not provided"} <small>(managed by IntentHarbour)</small></p>
                <label className="admin-field">Business phone<input value={accountDraft.phone} onChange={e => setAccountDraft(v => ({ ...v, phone: e.target.value }))} maxLength={40} /></label>
                <label className="admin-field">Business website<input type="url" placeholder="https://example.co.uk" value={accountDraft.website_url} onChange={e => setAccountDraft(v => ({ ...v, website_url: e.target.value }))} maxLength={300} /></label>
                <p><b>Services:</b> {Array.isArray(account.supplier.services) ? account.supplier.services.join(", ") : account.supplier.services || "Not specified"}</p>
                <p><b>Coverage:</b> {Array.isArray(account.supplier.locations) ? account.supplier.locations.join(", ") : account.supplier.locations || "Not specified"}</p>
                <button className="supplier-save-button" type="button" disabled={savingAccount} onClick={() => void saveAccountDetails()}><Save size={15}/>{savingAccount ? "Saving details…" : "Save business details"}</button>
              </article>
              <article className="website-card supplier-account-card"><div className="website-card-top"><h3>Commercial terms</h3><span className={"admin-status "+(account.terms?.billing_status==="active"?"status-qualified":"status-new")}>{account.terms?.billing_status || "Not configured"}</span></div>
                {account.terms ? <><div className="website-locations"><small>MONTHLY WEBSITE / TERRITORY FEE</small><h2>{new Intl.NumberFormat("en-GB",{style:"currency",currency:account.terms.currency||"GBP"}).format(Number(account.terms.monthly_fee||0))}</h2><small>QUALIFIED-LEAD FEE</small><h2>{new Intl.NumberFormat("en-GB",{style:"currency",currency:account.terms.currency||"GBP"}).format(Number(account.terms.qualified_lead_fee||0))}</h2><p><b>Billing start:</b> {account.terms.billing_start_date ? new Date(account.terms.billing_start_date+"T00:00:00").toLocaleDateString("en-GB") : "Not set"}</p>{account.terms.billing_notes && <p>{account.terms.billing_notes}</p>}</div></> : <p>No commercial terms have been configured yet. Please contact IntentHarbour.</p>}
              </article>
            </div>
            <div className="website-list-heading"><div><h2>Your invoices</h2><span>{account.invoices.length} invoice(s)</span></div></div>
            {!account.invoices.length ? <div className="website-empty"><h3>No invoices yet</h3><p>Invoices issued to your business will appear here.</p></div> : <div className="website-grid supplier-invoice-grid">{account.invoices.map((invoice:any)=><article className="website-card supplier-invoice-card" key={invoice.id}>
              <div className="website-card-top"><span className="website-card-icon"><ClipboardList size={18}/></span><span className={"admin-status "+(invoice.status==="paid"?"status-qualified":invoice.status==="overdue"?"status-lost":"status-contacted")}>{invoice.status}</span></div>
              <h2>{invoice.invoice_number}</h2><p>Invoice date: {invoice.invoice_date ? new Date(invoice.invoice_date+"T00:00:00").toLocaleDateString("en-GB") : "—"}</p><p>Due date: {invoice.due_date ? new Date(invoice.due_date+"T00:00:00").toLocaleDateString("en-GB") : "—"}</p>
              <div className="website-locations"><small>INVOICE TOTAL</small><h2>{new Intl.NumberFormat("en-GB",{style:"currency",currency:account.terms?.currency||"GBP"}).format(Number(invoice.total||0))}</h2><small>PAID</small><h2>{new Intl.NumberFormat("en-GB",{style:"currency",currency:account.terms?.currency||"GBP"}).format(Number(invoice.amount_paid||0))}</h2><small>BALANCE DUE</small><h2>{new Intl.NumberFormat("en-GB",{style:"currency",currency:account.terms?.currency||"GBP"}).format(Number(invoice.balance_due||0))}</h2></div>
              <div style={{marginTop:14,borderTop:"1px solid var(--border,#e5e7eb)",paddingTop:12}}><b>Invoice items</b>{(invoice.supplier_invoice_items||[]).map((item:any)=><p key={item.id}>{item.description} · {Number(item.quantity||1)} × {new Intl.NumberFormat("en-GB",{style:"currency",currency:account.terms?.currency||"GBP"}).format(Number(item.unit_amount||0))} <b>{new Intl.NumberFormat("en-GB",{style:"currency",currency:account.terms?.currency||"GBP"}).format(Number(item.line_total||0))}</b></p>)}</div>
              <div style={{marginTop:12,borderTop:"1px solid var(--border,#e5e7eb)",paddingTop:12}}><b>Payment history</b>{!(invoice.supplier_invoice_payments||[]).length?<p>No payments recorded.</p>:(invoice.supplier_invoice_payments||[]).map((p:any)=><p key={p.id}>{new Date(p.payment_date+"T00:00:00").toLocaleDateString("en-GB")} · {new Intl.NumberFormat("en-GB",{style:"currency",currency:account.terms?.currency||"GBP"}).format(Number(p.amount||0))} · {(p.payment_method||"").replaceAll("_"," ")} {p.payment_reference ? "· Ref: "+p.payment_reference : ""}</p>)}</div>
              {invoice.notes && <p>{invoice.notes}</p>}
            </article>)}</div>}
            <div className="website-list-heading"><div><h2>Account charge history</h2><span>Monthly fees and supplier-accepted lead charges</span></div></div>
            <div className="website-card supplier-charge-card"><div className="supplier-table-scroll"><table className="supplier-account-table"><thead><tr>{["Date","Charge","Description","Amount","Status"].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>
              {account.entries.map((entry:any)=><tr key={entry.id}><td>{new Date(entry.created_at).toLocaleDateString("en-GB")}</td><td>{entry.entry_type==="monthly_fee"?"Monthly fee":"Qualified lead"}</td><td>{entry.description||"—"}</td><td>{new Intl.NumberFormat("en-GB",{style:"currency",currency:entry.currency||account.terms?.currency||"GBP"}).format(Number(entry.amount||0))}</td><td>{entry.entry_status}</td></tr>)}
              {!account.entries.length&&<tr><td colSpan={5}>No charges recorded.</td></tr>}
            </tbody></table></div></div>
            <div className="admin-notice supplier-account-note">This page is a view-only account statement. It shows invoices and payments recorded by IntentHarbour. It does not take payments online. If you believe an invoice or payment record is incorrect, contact IntentHarbour before paying.</div>
          </>}
        </section>
        {loading ? <div className="admin-empty"><RefreshCw className="spin" size={20}/> Loading your enquiries…</div> : !data?.leads.length ? <div className="website-empty"><ClipboardList size={30}/><h2>No enquiries assigned yet</h2><p>When IntentHarbour assigns an eligible customer enquiry to your business, it will appear here.</p></div> : <div className="website-grid">{data.leads.map(lead => <article className="website-card" key={lead.id}>
          <div className="website-card-top"><span className="website-card-icon"><ClipboardList size={18}/></span><span className="admin-status status-contacted">{(lead.status || "assigned").replaceAll("_", " ")}</span></div>
          <h2>{lead.service_required || lead.job_description || "Customer enquiry"}</h2>
          <p className="website-industry">{lead.business_name || lead.customer_name || "Customer"}</p>
          {(lead.location || lead.postcode) && <p><MapPin size={14}/> {lead.location || lead.postcode}</p>}
          {lead.customer_name && <p>{lead.customer_name}</p>}
          {lead.email && <p><Mail size={14}/> <a href={`mailto:${lead.email}`}>{lead.email}</a></p>}
          {lead.phone && <p><Phone size={14}/> <a href={`tel:${lead.phone}`}>{lead.phone}</a></p>}
          {lead.message && <p className="website-notes">{lead.message}</p>}
          <section className="supplier-acceptance">
            <div className="supplier-acceptance-copy">
              <span className="supplier-progress-kicker">LEAD ACCEPTANCE</span>
              <h3><BadgeCheck size={17}/> Confirm this is a genuine, usable enquiry</h3>
              <p>Only accept when you have reviewed the details and consider the enquiry genuine and usable. Acceptance may create a pending charge under your agreed commercial terms.</p>
            </div>
            {data?.tracking?.[lead.id]?.supplier_accepted ? (
              <div className="supplier-accepted-state">
                <BadgeCheck size={17}/> Accepted {data.tracking[lead.id].accepted_at ? new Date(data.tracking[lead.id].accepted_at as string).toLocaleString("en-GB") : ""}
                {data.tracking[lead.id].acceptance_note && <p>{data.tracking[lead.id].acceptance_note}</p>}
              </div>
            ) : (
              <div className="supplier-acceptance-actions">
                <label className="supplier-progress-field">Acceptance note <span>Optional</span>
                  <textarea rows={2} maxLength={2000} value={acceptanceNotes[lead.id] || ""} onChange={e => setAcceptanceNotes(current => ({ ...current, [lead.id]: e.target.value }))} placeholder="Optional reason or brief confirmation." />
                </label>
                <button className="supplier-accept-button" type="button" disabled={acceptingLead === lead.id} onClick={() => void acceptLead(lead.id)}>
                  <BadgeCheck size={16}/>{acceptingLead === lead.id ? "Recording acceptance…" : "Accept as genuine and usable"}
                </button>
              </div>
            )}
          </section>
          <section className="supplier-progress">
            <div className="supplier-progress-heading">
              <div><span className="supplier-progress-kicker">ENQUIRY FOLLOW-UP</span><h3>Update lead progress</h3><p>Keep IntentHarbour informed as you work on this enquiry.</p></div>
              <span className="supplier-progress-icon"><Save size={17}/></span>
            </div>
            <div className="supplier-progress-fields">
              <label className="supplier-progress-field">Current stage
                <select value={trackingDrafts[lead.id]?.status || "received"} onChange={e => setTrackingDrafts(current => ({ ...current, [lead.id]: { ...(current[lead.id] || { status: "received", note: "" }), status: e.target.value } }))}>
                  <option value="received">Received</option><option value="contacted">Contacted customer</option><option value="quotation_sent">Quotation sent</option><option value="won">Won</option><option value="lost">Lost</option>
                </select>
              </label>
              <label className="supplier-progress-field">Update note <span>Optional</span>
                <textarea rows={3} maxLength={2000} value={trackingDrafts[lead.id]?.note || ""} onChange={e => setTrackingDrafts(current => ({ ...current, [lead.id]: { ...(current[lead.id] || { status: "received", note: "" }), note: e.target.value } }))} placeholder="For example: Spoke to the customer and arranged a site visit." />
                <small>{(trackingDrafts[lead.id]?.note || "").length}/2,000 characters</small>
              </label>
            </div>
            <div className="supplier-progress-actions">
              {data?.tracking?.[lead.id] && <small className="supplier-progress-updated">Last saved {new Date(data.tracking[lead.id].updated_at).toLocaleString("en-GB")}</small>}
              <button className="supplier-save-button" type="button" disabled={savingLead === lead.id} onClick={() => void saveProgress(lead.id)}><Save size={15}/>{savingLead === lead.id ? "Saving update…" : "Save update"}</button>
            </div>
          </section>
          {lead.created_at && <small>Received {new Date(lead.created_at).toLocaleDateString("en-GB")}</small>}
        </article>)}</div>}
      </section>
      <footer className="admin-footer"><span>IntentHarbour</span><span>Supplier partner portal</span></footer>
    </main>
  );
}
