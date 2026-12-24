"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { RefreshCw, TrendingUp, Users, Globe2, PoundSterling, Target } from "lucide-react";

type Report = {
  totals: { leads:number; accepted:number; won:number; monthlyRecorded:number; qualifiedRecorded:number; paid:number; outstanding:number; activeMonthlyCommitment:number };
  months: { month:string; leads:number; accepted:number; won:number; monthlyRecorded:number; qualifiedRecorded:number; collected:number }[];
  suppliers: { id:string; name:string; status:string; leads:number; accepted:number; won:number; acceptanceRate:number; winRate:number; monthlyRecorded:number; qualifiedRecorded:number; paid:number; outstanding:number }[];
  websites: { id:string; name:string; industry:string; status:string; leads:number; sent:number; won:number; qualifiedRecorded:number; qualifiedPaid:number }[];
};
let client: SupabaseClient | null = null;
function getClient() {
  if (!client) {
    const raw = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!raw || !key) throw new Error("Supabase is not configured.");
    const url = new URL(raw); url.pathname = url.pathname.replace(/(?:\\/rest\\/v1)+\\/?$/, "").replace(/\\/+$/, "");
    client = createClient(url.toString().replace(/\\/$/, ""), key, { auth: { persistSession:true, autoRefreshToken:true, detectSessionInUrl:true } });
  }
  return client;
}
const gbp = (n:number) => new Intl.NumberFormat("en-GB",{style:"currency",currency:"GBP"}).format(n||0);
const pct = (n:number) => Math.round(n||0)+"%";

export default function ConversionReportPage() {
  const [token,setToken]=useState(""),[email,setEmail]=useState(""),[report,setReport]=useState<Report|null>(null);
  const [loading,setLoading]=useState(true),[error,setError]=useState("");
  const load=useCallback(async(t:string)=>{
    setLoading(true);setError("");
    try {
      const res=await fetch("/api/admin/conversion-report",{headers:{Authorization:"Bearer "+t},cache:"no-store"});
      const data=await res.json(); if(!res.ok)throw new Error(data.error||"Could not load report.");
      setReport(data);
    } catch(e){setError(e instanceof Error?e.message:"Could not load report.");}
    finally{setLoading(false);}
  },[]);
  useEffect(()=>{
    const c=getClient();
    c.auth.getSession().then(({data,error:authError})=>{
      if(authError){setError(authError.message);setLoading(false);return;}
      if(data.session){setToken(data.session.access_token);setEmail(data.session.user.email||"");void load(data.session.access_token);}else setLoading(false);
    });
    const {data:listener}=c.auth.onAuthStateChange((_event,s)=>{
      setToken(s?.access_token||"");setEmail(s?.user.email||"");
      if(s)void load(s.access_token);else setLoading(false);
    });
    return ()=>listener.subscription.unsubscribe();
  },[load]);
  const maxLeads=useMemo(()=>Math.max(1,...(report?.months||[]).map(m=>m.leads)),[report]);
  if(!token)return <main className="admin-login-shell"><div className="admin-login-card"><div className="admin-brand-mark">ih</div><div className="admin-eyebrow">INTENTHARBOUR HQ</div><h1>Sign in required</h1><p>Sign in to the main admin dashboard first.</p><a className="admin-primary website-login-link" href="/admin">Go to admin sign in</a></div></main>;
  const t=report?.totals;
  return <main className="admin-shell">
    <header className="admin-topbar"><a href="/admin" className="admin-brand"><span className="admin-brand-mark">ih</span><span>intent<span>harbour</span><small>HQ / CONVERSION & REVENUE</small></span></a><div className="admin-user"><span>{email}</span><a className="website-nav-link" href="/admin">HQ dashboard</a><button onClick={async()=>{await getClient().auth.signOut();window.location.href="/admin";}}>Sign out</button></div></header>
    <section className="admin-content website-content">
      <div className="admin-page-heading"><div><div className="admin-eyebrow">BUSINESS INTELLIGENCE</div><h1>Conversion and revenue report</h1><p>Track lead conversion, supplier performance and revenue across your website portfolio.</p></div><button className="admin-refresh" onClick={()=>void load(token)} disabled={loading}><RefreshCw size={15}/> Refresh</button></div>
      {error&&<div className="admin-error admin-banner" role="alert">{error}</div>}
      <div className="admin-stats website-stats">
        <div><span>Customer leads</span><b>{loading?"…":t?.leads||0}</b><small>All recorded enquiries</small></div>
        <div><span>Accepted as genuine</span><b>{loading?"…":t?.accepted||0}</b><small>Supplier-confirmed</small></div>
        <div><span>Supplier-reported wins</span><b>{loading?"…":t?.won||0}</b><small>Marked won in portal</small></div>
        <div><span>Revenue recorded</span><b>{loading?"…":gbp((t?.monthlyRecorded||0)+(t?.qualifiedRecorded||0))}</b><small>{gbp(t?.paid||0)} paid · {gbp(t?.outstanding||0)} outstanding</small></div>
      </div>
      <div className="website-card" style={{marginBottom:22}}>
        <div className="website-list-heading"><div><h2>Lead trend</h2><span>Monthly lead volume, supplier acceptance and wins</span></div><span className="admin-status status-qualified">Last 6 months</span></div>
        {loading?<div className="admin-empty"><RefreshCw className="spin" size={20}/> Loading report…</div>:<div style={{display:"grid",gridTemplateColumns:"repeat(6,minmax(0,1fr))",gap:12,alignItems:"end",minHeight:190,paddingTop:18}}>
          {(report?.months||[]).map(m=><div key={m.month} style={{textAlign:"center",minWidth:0}}>
            <div style={{height:126,display:"flex",alignItems:"end",justifyContent:"center",gap:4,borderBottom:"1px solid var(--border, #e5e7eb)"}}>
              <div title={m.leads+" leads"} style={{height:Math.max(3,m.leads/maxLeads*116),width:"28%",background:"#64748b",borderRadius:"5px 5px 0 0"}}/>
              <div title={m.accepted+" accepted"} style={{height:Math.max(3,m.accepted/maxLeads*116),width:"28%",background:"#0f766e",borderRadius:"5px 5px 0 0"}}/>
              <div title={m.won+" won"} style={{height:Math.max(3,m.won/maxLeads*116),width:"28%",background:"#2563eb",borderRadius:"5px 5px 0 0"}}/>
            </div><b style={{display:"block",marginTop:8}}>{m.leads}</b><small>{m.month}</small>
          </div>)}
        </div>}
        <div style={{display:"flex",gap:18,flexWrap:"wrap",marginTop:16,fontSize:12,color:"var(--muted,#64748b)"}}><span>■ Leads</span><span style={{color:"#0f766e"}}>■ Accepted</span><span style={{color:"#2563eb"}}>■ Won</span></div>
      </div>
      <div className="website-grid" style={{marginBottom:22}}>
        <article className="website-card"><div className="website-card-top"><span className="website-card-icon"><PoundSterling size={20}/></span><span className="admin-status status-qualified">Monthly fees</span></div><h2>{gbp(t?.monthlyRecorded||0)}</h2><p>Monthly website and territory charges recorded in the ledger.</p><div className="website-locations"><small>ACTIVE MONTHLY COMMITMENT</small><h2>{gbp(t?.activeMonthlyCommitment||0)} / month</h2></div></article>
        <article className="website-card"><div className="website-card-top"><span className="website-card-icon"><Target size={20}/></span><span className="admin-status status-new">Qualified leads</span></div><h2>{gbp(t?.qualifiedRecorded||0)}</h2><p>Charges created after suppliers confirm an enquiry is genuine and usable.</p><div className="website-locations"><small>COLLECTED ACROSS BOTH CHARGE TYPES</small><h2>{gbp(t?.paid||0)}</h2><small>OUTSTANDING</small><h2>{gbp(t?.outstanding||0)}</h2></div></article>
      </div>
      <div className="website-list-heading"><div><h2>Supplier conversion and revenue</h2><span>{report?.suppliers.length||0} suppliers</span></div></div>
      {loading?<div className="admin-empty">Loading suppliers…</div>:<div className="website-grid" style={{marginBottom:24}}>{(report?.suppliers||[]).map(s=><article className="website-card" key={s.id}>
        <div className="website-card-top"><span className="website-card-icon"><TrendingUp size={19}/></span><span className={"admin-status "+(s.status==="active"?"status-qualified":"status-new")}>{s.status}</span></div><h2>{s.name}</h2>
        <div className="website-locations" style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
          <div><small>LEADS</small><h2>{s.leads}</h2></div><div><small>ACCEPTED</small><h2>{s.accepted}</h2></div>
          <div><small>ACCEPTANCE RATE</small><h2>{pct(s.acceptanceRate)}</h2></div><div><small>WIN RATE OF ACCEPTED</small><h2>{pct(s.winRate)}</h2></div>
          <div><small>WON</small><h2>{s.won}</h2></div><div><small>MONTHLY FEES</small><h2>{gbp(s.monthlyRecorded)}</h2></div>
        </div><div style={{marginTop:12,paddingTop:12,borderTop:"1px solid var(--border, #e5e7eb)"}}><small>QUALIFIED-LEAD REVENUE</small><h2>{gbp(s.qualifiedRecorded)}</h2><p>{gbp(s.paid)} paid · {gbp(s.outstanding)} outstanding</p></div>
      </article>)}</div>}
      <div className="website-list-heading"><div><h2>Website portfolio</h2><span>Lead generation and qualified-lead revenue by website</span></div></div>
      <div className="website-card" style={{overflowX:"auto"}}>
        <table style={{width:"100%",borderCollapse:"collapse",textAlign:"left",fontSize:13,minWidth:650}}><thead><tr>{["Website","Status","Leads","Sent","Won","Qualified revenue","Paid"].map(x=><th key={x} style={{padding:"12px 10px",borderBottom:"1px solid var(--border,#e5e7eb)"}}>{x}</th>)}</tr></thead><tbody>
          {(report?.websites||[]).map(w=><tr key={w.id}><td style={{padding:"12px 10px"}}><b>{w.name}</b><br/><small>{w.industry}</small></td><td>{w.status}</td><td>{w.leads}</td><td>{w.sent}</td><td>{w.won}</td><td>{gbp(w.qualifiedRecorded)}</td><td>{gbp(w.qualifiedPaid)}</td></tr>)}
          {!report?.websites.length&&<tr><td colSpan={7} style={{padding:16}}>No websites added yet.</td></tr>}
        </tbody></table>
      </div>
      <div className="admin-notice"><Users size={15}/> This report shows revenue recorded in the ledger, not accounting profit. Operating costs, taxes and unpaid supplier-side costs are not included. Lead outcomes depend on supplier portal updates. Monthly and qualified-lead revenue are shown separately.</div>
    </section>
    <footer className="admin-footer"><span>IntentHarbour HQ</span><span><Globe2 size={13}/> Conversion and revenue reporting</span></footer>
  </main>;
}
