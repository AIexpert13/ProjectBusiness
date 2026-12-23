"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { ArrowLeft, Building2, CheckCircle2, Clock3, Filter, LogOut, Mail, MessageSquare, Phone, RefreshCw, Search, ShieldCheck, X, Eye, EyeOff } from "lucide-react";

type Enquiry = {
  id: string; contact_name: string; business_name: string; email: string; phone: string | null;
  industry_services: string; message: string; source: string; status: "new" | "contacted" | "qualified" | "closed"; created_at: string;
};
type Status = Enquiry["status"];
const statuses: Status[] = ["new", "contacted", "qualified", "closed"];
const statusLabels: Record<Status, string> = { new: "New", contacted: "Contacted", qualified: "Qualified", closed: "Closed" };
let supabaseClient: SupabaseClient | null = null;
function getSupabase() {
  if (!supabaseClient) {
    const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!rawUrl || !anonKey) throw new Error("Supabase is not configured. Check the public Supabase URL and anon key in Vercel.");
    const parsedUrl = new URL(rawUrl);
    parsedUrl.pathname = parsedUrl.pathname.replace(/(?:\/rest\/v1)+\/?$/, "").replace(/\/+$/, "");
    const supabaseUrl = parsedUrl.toString().replace(/\/$/, "");
    supabaseClient = createClient(supabaseUrl, anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    });
  }
  return supabaseClient;
}
function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

export default function AdminPage() {
  const [session, setSession] = useState<{ access_token: string; user: { email?: string } } | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [enquiries, setEnquiries] = useState<Enquiry[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | Status>("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadEnquiries = useCallback(async (token: string) => {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/admin/enquiries", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to load enquiries.");
      setEnquiries(result.enquiries || []);
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to load enquiries."); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    const client = getSupabase();
    client.auth.getSession().then(({ data }) => {
      const current = data.session;
      if (current) {
        setSession({ access_token: current.access_token, user: { email: current.user.email } });
        void loadEnquiries(current.access_token);
      } else setLoading(false);
    });
    const { data: listener } = client.auth.onAuthStateChange((_event, current) => {
      if (current) {
        setSession({ access_token: current.access_token, user: { email: current.user.email } });
        void loadEnquiries(current.access_token);
      } else { setSession(null); setEnquiries([]); setLoading(false); }
    });
    return () => listener.subscription.unsubscribe();
  }, [loadEnquiries]);

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return enquiries.filter(item => (filter === "all" || item.status === filter) &&
      (!term || [item.contact_name, item.business_name, item.email, item.industry_services, item.message].join(" ").toLowerCase().includes(term)));
  }, [enquiries, filter, search]);
  const active = enquiries.find(item => item.id === selected) || null;
  const counts = useMemo(() => ({
    all: enquiries.length,
    new: enquiries.filter(item => item.status === "new").length,
    contacted: enquiries.filter(item => item.status === "contacted").length,
    qualified: enquiries.filter(item => item.status === "qualified").length,
    closed: enquiries.filter(item => item.status === "closed").length,
  }), [enquiries]);

  async function signIn(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    const { error: signInError } = await getSupabase().auth.signInWithPassword({ email: email.trim(), password });
    if (signInError) setError(signInError.message);
    setBusy(false);
  }
  async function updateStatus(id: string, status: Status) {
    if (!session) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/admin/enquiries", { method: "PATCH", headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` }, body: JSON.stringify({ id, status }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not update status.");
      setEnquiries(items => items.map(item => item.id === id ? { ...item, status } : item));
      setNotice("Enquiry status updated.");
    } catch (err) { setError(err instanceof Error ? err.message : "Could not update status."); }
    finally { setBusy(false); }
  }
  async function signOut() { await getSupabase().auth.signOut(); setSelected(null); setNotice(""); }

  if (!session) return <main className="admin-login-shell">
    <a href="/" className="admin-back"><ArrowLeft size={16}/> Back to IntentHarbour</a>
    <form className="admin-login-card" onSubmit={signIn}>
      <div className="admin-brand-mark">ih</div><div className="admin-eyebrow">INTENTHARBOUR HQ</div>
      <h1>Admin sign in</h1><p>Sign in with your authorised IntentHarbour administrator account.</p>
      <label htmlFor="admin-email">Email address</label><input id="admin-email" type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@yourbusiness.co.uk"/>
      <label htmlFor="admin-password">Password</label><div className="admin-password-wrap"><input id="admin-password" type={showPassword ? "text" : "password"} autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)} placeholder="Your password"/><button type="button" className="admin-password-toggle" onClick={()=>setShowPassword(value=>!value)} aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword}>{showPassword ? <EyeOff size={17}/> : <Eye size={17}/>}</button></div>
      {error && <div className="admin-error" role="alert">{error}</div>}
      <button className="admin-primary" disabled={busy}>{busy ? "Signing in…" : "Sign in securely"}</button>
      <small><ShieldCheck size={14}/> Access is restricted to approved administrator email addresses.</small>
    </form>
  </main>;

  return <main className="admin-shell">
    <header className="admin-topbar"><a href="/" className="admin-brand"><span className="admin-brand-mark">ih</span><span>intent<span>harbour</span><small>HQ / ADMINISTRATION</small></span></a><div className="admin-user"><span>{session.user.email}</span><a className="website-nav-link" href="/admin/websites">Websites</a><a className="website-nav-link" href="/admin/leads">Leads</a><a className="website-nav-link" href="/admin/suppliers">Suppliers</a><button onClick={signOut}><LogOut size={15}/> Sign out</button></div></header>
    <section className="admin-content">
      <div className="admin-page-heading"><div><div className="admin-eyebrow">PARTNER RELATIONSHIPS</div><h1>Enquiry management</h1><p>Review incoming partnership enquiries and keep track of every conversation.</p></div><button className="admin-refresh" onClick={()=>loadEnquiries(session.access_token)} disabled={loading}><RefreshCw size={15}/> Refresh</button></div>
      <div className="admin-stats">
        <button className={filter==="all"?"active":""} onClick={()=>setFilter("all")}><span>All enquiries</span><b>{counts.all}</b><small>Total received</small></button>
        <button className={filter==="new"?"active":""} onClick={()=>setFilter("new")}><span>New</span><b>{counts.new}</b><small>Awaiting review</small></button>
        <button className={filter==="contacted"?"active":""} onClick={()=>setFilter("contacted")}><span>Contacted</span><b>{counts.contacted}</b><small>Conversation started</small></button>
        <button className={filter==="qualified"?"active":""} onClick={()=>setFilter("qualified")}><span>Qualified</span><b>{counts.qualified}</b><small>Potential partner</small></button>
        <button className={filter==="closed"?"active":""} onClick={()=>setFilter("closed")}><span>Closed</span><b>{counts.closed}</b><small>Completed</small></button>
      </div>
      {error && <div className="admin-error admin-banner" role="alert">{error}</div>}
      {notice && <div className="admin-notice"><CheckCircle2 size={15}/>{notice}</div>}
      <div className="admin-workspace">
        <section className="admin-list-panel">
          <div className="admin-list-heading"><div><h2>Partnership enquiries</h2><span>{visible.length} {visible.length===1?"record":"records"}</span></div><div className="admin-search"><Search size={16}/><input aria-label="Search enquiries" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search enquiries"/></div></div>
          {loading ? <div className="admin-empty"><RefreshCw className="spin" size={20}/> Loading enquiries…</div> : visible.length===0 ? <div className="admin-empty"><MessageSquare size={23}/><b>No enquiries found</b><span>Try another filter or search term.</span></div> : <div className="admin-enquiry-list">{visible.map(item=><button key={item.id} className={selected===item.id?"admin-enquiry selected":"admin-enquiry"} onClick={()=>setSelected(item.id)}>
            <div className="admin-enquiry-top"><b>{item.business_name}</b><span className={"admin-status status-"+item.status}>{statusLabels[item.status]}</span></div>
            <span className="admin-enquiry-name">{item.contact_name} · {item.industry_services}</span><span className="admin-enquiry-date"><Clock3 size={12}/>{formatDate(item.created_at)}</span>
          </button>)}</div>}
        </section>
        <aside className="admin-detail-panel">
          {!active ? <div className="admin-empty detail-empty"><Building2 size={25}/><b>Select an enquiry</b><span>Contact details and the full message will appear here.</span></div> : <>
            <div className="admin-detail-heading"><div><div className="admin-eyebrow">ENQUIRY DETAILS</div><h2>{active.business_name}</h2><span>{active.contact_name}</span></div><button className="admin-close-detail" onClick={()=>setSelected(null)} aria-label="Close details"><X size={17}/></button></div>
            <div className="admin-detail-meta"><span><Mail size={15}/><a href={`mailto:${active.email}`}>{active.email}</a></span>{active.phone&&<span><Phone size={15}/><a href={`tel:${active.phone}`}>{active.phone}</a></span>}<span><Building2 size={15}/>{active.industry_services}</span><span><Clock3 size={15}/>{formatDate(active.created_at)}</span></div>
            <div className="admin-message"><label>MESSAGE</label><p>{active.message}</p></div>
            <div className="admin-status-control"><label htmlFor="enquiry-status">Enquiry status</label><select id="enquiry-status" value={active.status} disabled={busy} onChange={e=>updateStatus(active.id,e.target.value as Status)}>{statuses.map(status=><option key={status} value={status}>{statusLabels[status]}</option>)}</select><small>Changes are saved immediately.</small></div>
            <a className="admin-reply-link" href={`mailto:${active.email}?subject=${encodeURIComponent("IntentHarbour partnership enquiry")}`}><Mail size={15}/> Reply by email</a>
          </>}
        </aside>
      </div>
    </section>
    <footer className="admin-footer"><span>IntentHarbour HQ</span><span><ShieldCheck size={13}/> Restricted administrator access</span></footer>
  </main>;
}
