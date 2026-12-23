"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { ArrowLeft, Globe2, Plus, RefreshCw, Save, Trash2, X } from "lucide-react";

type Website = {
  id: string; name: string; industry: string; domain: string | null;
  target_locations: string; status: "planning" | "active" | "paused"; notes: string;
  created_at: string; updated_at: string;
};
type Draft = { name: string; industry: string; domain: string; target_locations: string; status: Website["status"]; notes: string };
const emptyDraft: Draft = { name: "", industry: "", domain: "", target_locations: "", status: "planning", notes: "" };
let supabaseClient: SupabaseClient | null = null;
function getSupabase() {
  if (!supabaseClient) {
    const raw = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!raw || !key) throw new Error("Supabase is not configured.");
    const url = new URL(raw);
    url.pathname = url.pathname.replace(/(?:\/rest\/v1)+\/?$/, "").replace(/\/+$/, "");
    supabaseClient = createClient(url.toString().replace(/\/$/, ""), key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  }
  return supabaseClient;
}

export default function WebsiteManagementPage() {
  const [token, setToken] = useState("");
  const [email, setEmail] = useState("");
  const [websites, setWebsites] = useState<Website[]>([]);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const request = useCallback(async (path: string, init: RequestInit = {}) => {
    const response = await fetch(path, { ...init, headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, ...(init.headers || {}) }, cache: "no-store" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "The request could not be completed.");
    return result;
  }, [token]);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true); setError("");
    try { const result = await request("/api/admin/websites"); setWebsites(result.websites || []); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not load websites."); }
    finally { setLoading(false); }
  }, [request, token]);

  useEffect(() => {
    const client = getSupabase();
    client.auth.getSession().then(({ data }) => {
      if (data.session) { setToken(data.session.access_token); setEmail(data.session.user.email || ""); }
      else setLoading(false);
    });
    const { data: listener } = client.auth.onAuthStateChange((_event, session) => {
      setToken(session?.access_token || ""); setEmail(session?.user.email || "");
      if (!session) setLoading(false);
    });
    return () => listener.subscription.unsubscribe();
  }, []);
  useEffect(() => { if (token) void load(); }, [token, load]);

  const counts = useMemo(() => ({
    total: websites.length,
    active: websites.filter(w => w.status === "active").length,
    planning: websites.filter(w => w.status === "planning").length,
    paused: websites.filter(w => w.status === "paused").length,
  }), [websites]);

  function startNew() { setEditingId(null); setDraft(emptyDraft); setShowForm(true); setError(""); setNotice(""); }
  function startEdit(site: Website) {
    setEditingId(site.id);
    setDraft({ name: site.name, industry: site.industry, domain: site.domain || "", target_locations: site.target_locations, status: site.status, notes: site.notes });
    setShowForm(true); setError(""); setNotice("");
  }
  async function submit(event: FormEvent) {
    event.preventDefault(); setSaving(true); setError(""); setNotice("");
    try {
      const result = await request("/api/admin/websites", {
        method: editingId ? "PATCH" : "POST",
        body: JSON.stringify(editingId ? { ...draft, id: editingId } : draft),
      });
      if (editingId) setWebsites(items => items.map(item => item.id === editingId ? result.website : item));
      else setWebsites(items => [result.website, ...items]);
      setShowForm(false); setEditingId(null); setDraft(emptyDraft); setNotice(editingId ? "Website updated." : "Website added to your portfolio.");
    } catch (e) { setError(e instanceof Error ? e.message : "Could not save website."); }
    finally { setSaving(false); }
  }
  async function remove(site: Website) {
    if (!window.confirm(`Delete "${site.name}" from your website portfolio? This cannot be undone.`)) return;
    setError(""); setNotice("");
    try { await request("/api/admin/websites", { method: "DELETE", body: JSON.stringify({ id: site.id }) }); setWebsites(items => items.filter(item => item.id !== site.id)); setNotice("Website removed."); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not delete website."); }
  }
  async function signOut() { await getSupabase().auth.signOut(); window.location.href = "/admin"; }

  if (!token) return <main className="admin-login-shell"><div className="admin-login-card"><div className="admin-brand-mark">ih</div><div className="admin-eyebrow">INTENTHARBOUR HQ</div><h1>Sign in required</h1><p>Sign in to the main admin dashboard first, then open Website Management.</p><a className="admin-primary website-login-link" href="/admin">Go to admin sign in</a></div></main>;

  return <main className="admin-shell">
    <header className="admin-topbar"><a href="/admin" className="admin-brand"><span className="admin-brand-mark">ih</span><span>intent<span>harbour</span><small>HQ / WEBSITE PORTFOLIO</small></span></a><div className="admin-user"><span>{email}</span><a className="website-nav-link" href="/admin">Enquiries</a><a className="website-nav-link" href="/admin/leads">Leads</a><a className="website-nav-link" href="/admin/suppliers">Suppliers</a><button onClick={signOut}>Sign out</button></div></header>
    <section className="admin-content website-content">
      <div className="admin-page-heading"><div><div className="admin-eyebrow">PORTFOLIO MANAGEMENT</div><h1>Your websites</h1><p>Keep every niche website, target market and launch status organised in one place.</p></div><button className="admin-primary website-add-button" onClick={startNew}><Plus size={16}/> Add website</button></div>
      <div className="admin-stats website-stats">
        <div><span>Total websites</span><b>{counts.total}</b><small>In your portfolio</small></div>
        <div><span>Active</span><b>{counts.active}</b><small>Live or operating</small></div>
        <div><span>Planning</span><b>{counts.planning}</b><small>Being prepared</small></div>
        <div><span>Paused</span><b>{counts.paused}</b><small>Temporarily on hold</small></div>
      </div>
      {error && <div className="admin-error admin-banner" role="alert">{error}</div>}
      {notice && <div className="admin-notice">{notice}</div>}
      {showForm && <form className="website-form" onSubmit={submit}>
        <div className="website-form-heading"><div><div className="admin-eyebrow">{editingId ? "EDIT WEBSITE" : "NEW WEBSITE"}</div><h2>{editingId ? "Update website details" : "Add a website to your portfolio"}</h2></div><button type="button" className="admin-close-detail" onClick={()=>setShowForm(false)} aria-label="Close form"><X size={18}/></button></div>
        <div className="website-form-grid">
          <label>Website / project name<input required maxLength={120} value={draft.name} onChange={e=>setDraft(d=>({...d,name:e.target.value}))} placeholder="e.g. Industrial Racking UK"/></label>
          <label>Industry / niche<input required maxLength={120} value={draft.industry} onChange={e=>setDraft(d=>({...d,industry:e.target.value}))} placeholder="e.g. Industrial racking"/></label>
          <label>Domain or website URL<input value={draft.domain} onChange={e=>setDraft(d=>({...d,domain:e.target.value}))} placeholder="e.g. industrialracking.co.uk"/></label>
          <label>Target towns / locations<input value={draft.target_locations} onChange={e=>setDraft(d=>({...d,target_locations:e.target.value}))} placeholder="e.g. Bedford, Milton Keynes, Northampton"/></label>
          <label>Status<select value={draft.status} onChange={e=>setDraft(d=>({...d,status:e.target.value as Draft["status"]}))}><option value="planning">Planning</option><option value="active">Active</option><option value="paused">Paused</option></select></label>
          <label className="website-notes-field">Notes<textarea rows={3} value={draft.notes} onChange={e=>setDraft(d=>({...d,notes:e.target.value}))} placeholder="Add launch plans, priorities or other useful notes."/></label>
        </div>
        <div className="website-form-actions"><button type="button" className="website-cancel" onClick={()=>setShowForm(false)}>Cancel</button><button className="admin-primary" disabled={saving}><Save size={15}/>{saving ? "Saving…" : editingId ? "Save changes" : "Add website"}</button></div>
      </form>}
      <div className="website-list-heading"><div><h2>Website portfolio</h2><span>{websites.length} {websites.length === 1 ? "website" : "websites"}</span></div><button className="admin-refresh" onClick={()=>void load()} disabled={loading}><RefreshCw size={15}/> Refresh</button></div>
      {loading ? <div className="admin-empty"><RefreshCw className="spin" size={20}/> Loading portfolio…</div> : websites.length === 0 ? <div className="website-empty"><Globe2 size={30}/><h2>Your portfolio starts here</h2><p>Add your first niche website to start organising your rank-and-rent business.</p><button className="admin-primary" onClick={startNew}><Plus size={15}/> Add your first website</button></div> : <div className="website-grid">{websites.map(site=><article className="website-card" key={site.id}>
        <div className="website-card-top"><span className="website-card-icon"><Globe2 size={19}/></span><span className={"admin-status status-"+(site.status==="planning"?"new":site.status==="active"?"qualified":"closed")}>{site.status}</span></div>
        <h2>{site.name}</h2><p className="website-industry">{site.industry}</p>
        {site.domain && <a className="website-domain" href={/^https?:\/\//i.test(site.domain) ? site.domain : `https://${site.domain}`} target="_blank" rel="noreferrer">{site.domain}</a>}
        <div className="website-locations"><small>TARGET LOCATIONS</small><p>{site.target_locations || "Not specified yet"}</p></div>
        {site.notes && <p className="website-notes">{site.notes}</p>}
        <div className="website-card-actions"><button onClick={()=>startEdit(site)}>Edit details</button><button className="website-delete" onClick={()=>void remove(site)} aria-label={`Delete ${site.name}`}><Trash2 size={15}/> Delete</button></div>
      </article>)}</div>}
    </section>
    <footer className="admin-footer"><span>IntentHarbour HQ</span><span>Website portfolio management</span></footer>
  </main>;
}
