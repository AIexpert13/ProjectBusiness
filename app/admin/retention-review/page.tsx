"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { RefreshCw, ShieldCheck, CalendarClock, AlertCircle } from "lucide-react";

type Item = { key:string; label:string; available:boolean; total:number|null; due:number|null; cutoff:string; note:string; error?:string };
type Report = { generatedAt:string; items:Item[]; automaticDeletionEnabled:boolean };
let client:SupabaseClient|null=null;
function supabase(){
  if(!client){
    const raw=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if(!raw||!key)throw new Error("Supabase is not configured.");
    const url=new URL(raw);url.pathname=url.pathname.replace(/(?:\/rest\/v1)+\/?$/,"").replace(/\/+$/,"");
    client=createClient(url.toString().replace(/\/$/,""),key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
  }
  return client;
}
const date=(value:string)=>new Date(value).toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric"});

export default function RetentionReviewPage(){
  const [token,setToken]=useState(""),[email,setEmail]=useState("");
  const [report,setReport]=useState<Report|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState("");
  const load=useCallback(async(currentToken:string)=>{
    if(!currentToken)return;
    setLoading(true);setError("");
    try{
      const response=await fetch("/api/admin/retention-review",{headers:{Authorization:"Bearer "+currentToken},cache:"no-store"});
      const result=await response.json();
      if(!response.ok)throw new Error(result.error||"Could not load the retention review.");
      setReport(result);
    }catch(e){setError(e instanceof Error?e.message:"Could not load the retention review.");}
    finally{setLoading(false);}
  },[]);
  useEffect(()=>{
    let active=true;let subscription:{unsubscribe:()=>void}|undefined;
    try{
      const c=supabase();
      c.auth.getSession().then(({data,error})=>{
        if(!active)return;
        if(error){setError(error.message);setLoading(false);return;}
        if(data.session){setToken(data.session.access_token);setEmail(data.session.user.email||"");void load(data.session.access_token);}
        else setLoading(false);
      }).catch(e=>{if(active){setError(e instanceof Error?e.message:"Unable to check administrator session.");setLoading(false);}});
      const {data:listener}=c.auth.onAuthStateChange((_event,s)=>{
        if(!active)return;
        setToken(s?.access_token||"");setEmail(s?.user.email||"");
        if(s)void load(s.access_token);else{setReport(null);setLoading(false);}
      });
      subscription=listener.subscription;
    }catch(e){setError(e instanceof Error?e.message:"Unable to initialise admin session.");setLoading(false);}
    return()=>{active=false;subscription?.unsubscribe();};
  },[load]);
  if(!token)return <main className="admin-login-shell"><div className="admin-login-card"><div className="admin-brand-mark">ih</div><div className="admin-eyebrow">INTENTHARBOUR HQ</div><h1>Sign in required</h1><p>Sign in to the main admin dashboard first.</p><a className="admin-primary website-login-link" href="/admin">Go to admin sign in</a></div></main>;
  const dueCount=report?.items.reduce((n,item)=>n+(item.available?(item.due||0):0),0)||0;
  return <main className="admin-shell">
    <header className="admin-topbar"><a href="/admin" className="admin-brand"><span className="admin-brand-mark">ih</span><span>intent<span>harbour</span><small>HQ / RETENTION REVIEW</small></span></a><div className="admin-user"><span>{email}</span><a className="website-nav-link" href="/admin">HQ dashboard</a><button onClick={async()=>{await supabase().auth.signOut();window.location.href="/admin";}}>Sign out</button></div></header>
    <section className="admin-content website-content">
      <div className="admin-page-heading"><div><div className="admin-eyebrow">DATA GOVERNANCE</div><h1>Data retention review</h1><p>Identify records that have reached their scheduled review date.</p></div><div style={{display:"flex",gap:10,flexWrap:"wrap"}}><a className="admin-primary website-login-link" href="/admin/retention-actions">Open manual review decisions</a><button className="admin-refresh" onClick={()=>void load(token)} disabled={loading}><RefreshCw size={15}/> Refresh report</button></div></div>
      {error&&<div className="admin-error admin-banner" role="alert">{error}</div>}
      <div className="admin-notice" style={{display:"flex",alignItems:"flex-start",gap:10}}><ShieldCheck size={17}/><span><strong>Read-only report.</strong> It does not delete, anonymise or modify any records. A record being due for review is not an instruction to delete it. Check supplier, invoice, payment, complaint and legal-hold links first.</span></div>
      <div className="admin-stats website-stats"><div><span>Records due for review</span><b>{loading?"…":dueCount}</b><small>Across available categories</small></div><div><span>Categories checked</span><b>{loading?"…":report?.items.filter(x=>x.available).length||0}</b><small>Available data sources</small></div><div><span>Automatic deletion</span><b>No</b><small>Disabled by design</small></div><div><span>Report generated</span><b style={{fontSize:17}}>{report?date(report.generatedAt):"—"}</b><small>Refresh to update</small></div></div>
      <div className="website-list-heading"><div><h2>Retention categories</h2><span>Counts older than each category's review threshold</span></div></div>
      {loading?<div className="admin-empty"><RefreshCw className="spin" size={20}/> Generating retention report…</div>:<div className="website-grid">{(report?.items||[]).map(item=><article key={item.key} className="website-card"><div className="website-card-top"><span className="website-card-icon"><CalendarClock size={20}/></span><span className={"admin-status "+(item.available?(item.due?"status-reviewing":"status-qualified"):"status-paused")}>{item.available?(item.due?"Review required":"Within schedule"):"Unavailable"}</span></div><h2>{item.label}</h2><div className="admin-stats" style={{gridTemplateColumns:"1fr 1fr",margin:"16px 0"}}><div><span>Total records</span><b>{item.available?item.total:"—"}</b></div><div><span>Due for review</span><b>{item.available?item.due:"—"}</b></div></div><p>{item.note}</p><div className="website-locations"><small>Review threshold: {date(item.cutoff)}</small></div>{item.error&&<p className="admin-error">{item.error}</p>}</article>)}</div>}
      <div className="admin-notice" style={{marginTop:22}}><AlertCircle size={16}/> Before any cleanup, review the record in its source area and preserve the evidence needed for active work, billing, accounting or disputes. Financial records should not be removed as part of routine enquiry cleanup.</div>
      <p style={{color:"#77847d",fontSize:12,marginTop:16}}>Internal schedule: <code>docs/data-retention-schedule.md</code>. Standard review periods are operational guidelines and should be checked against applicable legal and tax requirements.</p>
    </section><footer className="admin-footer"><span>IntentHarbour HQ</span><span><ShieldCheck size={13}/> Restricted administrator access</span></footer>
  </main>;
}
