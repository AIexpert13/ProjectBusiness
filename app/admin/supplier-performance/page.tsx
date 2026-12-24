"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { RefreshCw, TrendingUp, Users, Target, PoundSterling, Trophy, Search } from "lucide-react";

type Supplier = {
  id: string; company_name: string; email: string; status: string; services: string; locations: string;
  leads_received: number; accepted: number; contacted: number; quotations_sent: number; won: number; lost: number;
  revenue_recorded: number; revenue_paid: number; revenue_outstanding: number;
};
let client: SupabaseClient | null = null;
function getClient() {
  if (!client) {
    const raw = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!raw || !key) throw new Error("Supabase is not configured.");
    const url = new URL(raw); url.pathname = url.pathname.replace(/(?:\/rest\/v1)+\/?$/, "").replace(/\/+$/, "");
    client = createClient(url.toString().replace(/\/$/, ""), key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  }
  return client;
}
const money = (n: number) => new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(n || 0);

export default function SupplierPerformancePage() {
  const [token, setToken] = useState(""), [email, setEmail] = useState("");
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true), [error, setError] = useState(""), [search, setSearch] = useState("");
  const [selected, setSelected] = useState("all");
  const load = useCallback(async (authToken: string) => {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/admin/supplier-performance", { headers: { Authorization: "Bearer " + authToken }, cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load supplier performance.");
      setSuppliers(data.suppliers || []);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not load supplier performance."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => {
    const c = getClient();
    c.auth.getSession().then(({ data, error: authError }) => {
      if (authError) { setError(authError.message); setLoading(false); return; }
      if (data.session) { setToken(data.session.access_token); setEmail(data.session.user.email || ""); void load(data.session.access_token); }
      else setLoading(false);
    });
    const { data: listener } = c.auth.onAuthStateChange((_event, session) => {
      setToken(session?.access_token || ""); setEmail(session?.user.email || "");
      if (session) void load(session.access_token); else setLoading(false);
    });
    return () => listener.subscription.unsubscribe();
  }, [load]);
  const visible = useMemo(() => suppliers.filter(s => {
    const matchesSearch = !search.trim() || [s.company_name, s.email, s.services, s.locations].join(" ").toLowerCase().includes(search.trim().toLowerCase());
    return matchesSearch && (selected === "all" || s.status === selected);
  }), [suppliers, search, selected]);
  const totals = useMemo(() => suppliers.reduce((a, s) => ({
    leads: a.leads + s.leads_received, accepted: a.accepted + s.accepted, won: a.won + s.won,
    recorded: a.recorded + s.revenue_recorded, paid: a.paid + s.revenue_paid, outstanding: a.outstanding + s.revenue_outstanding
  }), { leads: 0, accepted: 0, won: 0, recorded: 0, paid: 0, outstanding: 0 }), [suppliers]);
  if (!token) return <main className="admin-login-shell"><div className="admin-login-card"><div className="admin-brand-mark">ih</div><div className="admin-eyebrow">INTENTHARBOUR HQ</div><h1>Sign in required</h1><p>Sign in to the main admin dashboard first.</p><a className="admin-primary website-login-link" href="/admin">Go to admin sign in</a></div></main>;
  return <main className="admin-shell">
    <header className="admin-topbar"><a href="/admin" className="admin-brand"><span className="admin-brand-mark">ih</span><span>intent<span>harbour</span><small>HQ / SUPPLIER PERFORMANCE</small></span></a><div className="admin-user"><span>{email}</span><a className="website-nav-link" href="/admin">HQ dashboard</a><button onClick={async () => { await getClient().auth.signOut(); window.location.href = "/admin"; }}>Sign out</button></div></header>
    <section className="admin-content website-content">
      <div className="admin-page-heading"><div><div className="admin-eyebrow">PARTNER NETWORK</div><h1>Supplier performance</h1><p>Compare lead handling, outcomes and qualified-lead revenue across your supplier network.</p></div><button className="admin-refresh" onClick={() => void load(token)} disabled={loading}><RefreshCw size={15}/> Refresh</button></div>
      {error && <div className="admin-error admin-banner" role="alert">{error}</div>}
      <div className="admin-stats website-stats">
        <div><span>Leads sent</span><b>{loading ? "…" : totals.leads}</b><small>Assigned and sent to suppliers</small></div>
        <div><span>Accepted as genuine</span><b>{loading ? "…" : totals.accepted}</b><small>Supplier-confirmed leads</small></div>
        <div><span>Won</span><b>{loading ? "…" : totals.won}</b><small>Supplier-reported wins</small></div>
        <div><span>Qualified-lead revenue</span><b>{loading ? "…" : money(totals.recorded)}</b><small>{money(totals.paid)} paid · {money(totals.outstanding)} outstanding</small></div>
      </div>
      <div className="website-list-heading"><div><h2>Supplier breakdown</h2><span>{visible.length} suppliers</span></div><div className="admin-search"><Search size={16}/><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search suppliers" aria-label="Search suppliers"/></div></div>
      <div className="website-filter-row" style={{display:"flex",gap:8,flexWrap:"wrap",marginBottom:18}}>
        {["all","active","prospect","paused","inactive"].map(status => <button key={status} className={selected === status ? "admin-primary" : "website-cancel"} onClick={() => setSelected(status)}>{status === "all" ? "All suppliers" : status[0].toUpperCase()+status.slice(1)}</button>)}
      </div>
      {loading ? <div className="admin-empty"><RefreshCw className="spin" size={20}/> Loading performance…</div> : visible.length === 0 ? <div className="website-empty"><Users size={30}/><h2>No suppliers found</h2><p>Try another search or status filter.</p></div> :
        <div className="website-grid">{visible.map(s => {
          const conversion = s.accepted ? Math.round((s.won / s.accepted) * 100) : 0;
          return <article className="website-card" key={s.id}>
            <div className="website-card-top"><span className="website-card-icon"><TrendingUp size={19}/></span><span className={"admin-status "+(s.status === "active" ? "status-qualified" : s.status === "prospect" ? "status-new" : "status-closed")}>{s.status}</span></div>
            <h2>{s.company_name}</h2><p>{s.email}</p>
            <div className="website-locations">
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
                <div><small>LEADS RECEIVED</small><h2>{s.leads_received}</h2></div>
                <div><small>ACCEPTED</small><h2>{s.accepted}</h2></div>
                <div><small>CONTACTED</small><h2>{s.contacted}</h2></div>
                <div><small>QUOTATIONS SENT</small><h2>{s.quotations_sent}</h2></div>
                <div><small>WON</small><h2>{s.won}</h2></div>
                <div><small>LOST</small><h2>{s.lost}</h2></div>
              </div>
              <div style={{marginTop:14,paddingTop:12,borderTop:"1px solid var(--border, #e5e7eb)"}}>
                <small>WIN RATE OF ACCEPTED LEADS</small><h2>{conversion}%</h2>
                <small>QUALIFIED-LEAD REVENUE</small><h2>{money(s.revenue_recorded)}</h2>
                <p>{money(s.revenue_paid)} paid · {money(s.revenue_outstanding)} outstanding</p>
              </div>
              {s.services && <p><small>SERVICES</small><br/>{s.services}</p>}
              {s.locations && <p><small>COVERAGE</small><br/>{s.locations}</p>}
            </div>
          </article>;
        })}</div>}
      <div className="admin-notice"><Target size={15}/> Lead outcomes are based on supplier portal updates. Revenue includes qualified-lead charges only, not monthly website fees.</div>
    </section>
    <footer className="admin-footer"><span>IntentHarbour HQ</span><span>Supplier performance reporting</span></footer>
  </main>;
}
