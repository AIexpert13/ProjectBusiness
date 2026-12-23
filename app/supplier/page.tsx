"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { LogOut, RefreshCw, ClipboardList, Mail, Phone, MapPin, Save } from "lucide-react";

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
type Tracking = { status: string; supplier_note: string | null; updated_at: string };
type PortalData = { supplier: { company_name: string; contact_name: string }; leads: Lead[]; tracking: Record<string, Tracking> };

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
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [trackingDrafts, setTrackingDrafts] = useState<Record<string, { status: string; note: string }>>({});
  const [savingLead, setSavingLead] = useState("");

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
        {loading ? <div className="admin-empty"><RefreshCw className="spin" size={20}/> Loading your enquiries…</div> : !data?.leads.length ? <div className="website-empty"><ClipboardList size={30}/><h2>No enquiries assigned yet</h2><p>When IntentHarbour assigns an eligible customer enquiry to your business, it will appear here.</p></div> : <div className="website-grid">{data.leads.map(lead => <article className="website-card" key={lead.id}>
          <div className="website-card-top"><span className="website-card-icon"><ClipboardList size={18}/></span><span className="admin-status status-contacted">{(lead.status || "assigned").replaceAll("_", " ")}</span></div>
          <h2>{lead.service_required || lead.job_description || "Customer enquiry"}</h2>
          <p className="website-industry">{lead.business_name || lead.customer_name || "Customer"}</p>
          {(lead.location || lead.postcode) && <p><MapPin size={14}/> {lead.location || lead.postcode}</p>}
          {lead.customer_name && <p>{lead.customer_name}</p>}
          {lead.email && <p><Mail size={14}/> <a href={`mailto:${lead.email}`}>{lead.email}</a></p>}
          {lead.phone && <p><Phone size={14}/> <a href={`tel:${lead.phone}`}>{lead.phone}</a></p>}
          {lead.message && <p className="website-notes">{lead.message}</p>}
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
