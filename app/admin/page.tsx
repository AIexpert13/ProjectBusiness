"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { ArrowRight, BarChart3, Building2, FileText, Globe2, LogOut, Mail, RefreshCw, ShieldCheck, Users, PoundSterling } from "lucide-react";

type Counts = { websites:number; activeWebsites:number; leads:number; newLeads:number; suppliers:number; activeSuppliers:number; enquiries:number; newEnquiries:number };
let client: SupabaseClient | null = null;
function supabase() {
  if (!client) {
    const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!rawUrl || !anonKey) throw new Error("Supabase is not configured. Check the public Supabase URL and anon key in Vercel.");
    const parsedUrl = new URL(rawUrl);
    parsedUrl.pathname = parsedUrl.pathname.replace(/(?:\/rest\/v1)+\/?$/, "").replace(/\/+$/, "");
    const supabaseUrl = parsedUrl.toString().replace(/\/$/, "");
    client = createClient(supabaseUrl, anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    });
  }
  return client;
}

export default function AdminPage() {
  const [session,setSession]=useState<{token:string;email:string}|null>(null);
  const [counts,setCounts]=useState<Counts>({websites:0,activeWebsites:0,leads:0,newLeads:0,suppliers:0,activeSuppliers:0,enquiries:0,newEnquiries:0});
  const [loading,setLoading]=useState(true); const [busy,setBusy]=useState(false); const [error,setError]=useState("");
  const load=useCallback(async(token:string)=>{
    setLoading(true);setError("");
    try {
      const headers={Authorization:"Bearer "+token};
      const [w,l,s,e]=await Promise.all([
        fetch("/api/admin/websites",{headers,cache:"no-store"}),fetch("/api/admin/leads",{headers,cache:"no-store"}),
        fetch("/api/admin/suppliers",{headers,cache:"no-store"}),fetch("/api/admin/enquiries",{headers,cache:"no-store"})
      ]);
      const results=await Promise.all([w.json(),l.json(),s.json(),e.json()]);
      const responses=[w,l,s,e]; const failed=responses.findIndex(r=>!r.ok);
      if(failed>=0) throw new Error(results[failed].error||"Could not load all HQ figures.");
      const [wd,ld,sd,ed]=results;
      setCounts({websites:(wd.websites||[]).length,activeWebsites:(wd.websites||[]).filter((x:any)=>x.status==="active").length,
        leads:(ld.leads||[]).length,newLeads:(ld.leads||[]).filter((x:any)=>x.status==="new").length,
        suppliers:(sd.suppliers||[]).length,activeSuppliers:(sd.suppliers||[]).filter((x:any)=>x.status==="active").length,
        enquiries:(ed.enquiries||[]).length,newEnquiries:(ed.enquiries||[]).filter((x:any)=>x.status==="new").length});
    } catch(e) {setError(e instanceof Error?e.message:"Could not load HQ overview.");}
    finally {setLoading(false);}
  },[]);
  useEffect(()=>{
    let active = true;
    let subscription: { unsubscribe: () => void } | undefined;
    try {
      const c=supabase();
      c.auth.getSession().then(({data,error:sessionError})=>{
        if (!active) return;
        if (sessionError) { setError(sessionError.message); setLoading(false); return; }
        const s=data.session;
        if(s){setSession({token:s.access_token,email:s.user.email||""});void load(s.access_token);}
        else setLoading(false);
      }).catch((err)=>{if(active){setError(err instanceof Error?err.message:"Unable to check administrator session.");setLoading(false);}});
      const {data:listener}=c.auth.onAuthStateChange((_event,s)=>{
        if(!active) return;
        if(s){setSession({token:s.access_token,email:s.user.email||""});void load(s.access_token);}
        else{setSession(null);setLoading(false);}
      });
      subscription=listener.subscription;
    } catch(err) {
      setError(err instanceof Error?err.message:"Unable to initialise administrator sign-in.");
      setLoading(false);
    }
    return ()=>{active=false;subscription?.unsubscribe();};
  },[load]);
  async function signIn(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();setBusy(true);setError("");
    try {
      const form=new FormData(e.currentTarget);
      const email=String(form.get("email")||"").trim();
      const password=String(form.get("password")||"");
      const {error}=await supabase().auth.signInWithPassword({email,password});
      if(error)setError(error.message);
    } catch(err) {setError(err instanceof Error?err.message:"Unable to sign in.");}
    finally {setBusy(false);}
  }
  async function signOut(){try{await supabase().auth.signOut();}catch(err){setError(err instanceof Error?err.message:"Unable to sign out.");}}
  if(!session)return <main className="admin-login-shell"><a href="/" className="admin-back">← Back to IntentHarbour</a><form className="admin-login-card" onSubmit={signIn}><div className="admin-brand-mark">ih</div><div className="admin-eyebrow">INTENTHARBOUR HQ</div><h1>Admin sign in</h1><p>Sign in with your authorised administrator account.</p><label htmlFor="admin-email">Email address</label><input id="admin-email" name="email" type="email" autoComplete="username" required/><label htmlFor="admin-password">Password</label><input id="admin-password" name="password" type="password" autoComplete="current-password" required/>{error&&<div className="admin-error" role="alert">{error}</div>}<button className="admin-primary" disabled={busy}>{busy?"Signing in…":"Sign in securely"}</button><small><ShieldCheck size={14}/> Restricted administrator access.</small></form></main>;
  const sections=[
    {title:"Websites",description:"Manage your niche website portfolio, target markets and launch status.",href:"/admin/websites",count:counts.websites,detail:counts.activeWebsites+" active",icon:<Globe2 size={21}/>},
    {title:"Leads",description:"Review customer enquiries, update lead status and assign suppliers.",href:"/admin/leads",count:counts.leads,detail:counts.newLeads+" new to review",icon:<Building2 size={21}/>},
    {title:"Suppliers",description:"Manage supplier profiles, service coverage and website relationships.",href:"/admin/suppliers",count:counts.suppliers,detail:counts.activeSuppliers+" active",icon:<Users size={21}/>},
    {title:"Partnership enquiries",description:"Review businesses interested in working with IntentHarbour.",href:"/admin/enquiries",count:counts.enquiries,detail:counts.newEnquiries+" new",icon:<Mail size={21}/>},
    {title:"Supplier performance",description:"Compare supplier lead handling, accepted enquiries, wins and qualified-lead revenue.",href:"/admin/supplier-performance",count:"",detail:"Lead outcomes and supplier results",icon:<Users size={21}/>},
    {title:"Conversion and revenue report",description:"Review monthly lead trends, supplier conversion, website performance and revenue collected or outstanding.",href:"/admin/conversion-report",count:"",detail:"Portfolio reporting and trends",icon:<BarChart3 size={21}/>},
    {title:"Revenue",description:"Manage supplier commercial terms and track qualified-lead charges and payment status.",href:"/admin/revenue",count:"",detail:"Fees and revenue ledger",icon:<PoundSterling size={21}/>},
    {title:"Supplier statements",description:"View each supplier account with its charges, invoices, payments and outstanding balance.",href:"/admin/statements",count:"",detail:"Account history and balances",icon:<FileText size={21}/>},
    {title:"Data retention review",description:"Identify customer, supplier and financial records that have reached their scheduled review date. No automatic deletion.",href:"/admin/retention-review",count:"",detail:"Read-only privacy and retention checks",icon:<ShieldCheck size={21}/>},
  ];
  return <main className="admin-shell">
    <header className="admin-topbar"><a href="/admin" className="admin-brand"><span className="admin-brand-mark">ih</span><span>intent<span>harbour</span><small>HQ / OVERVIEW</small></span></a><div className="admin-user"><span>{session.email}</span><button onClick={signOut}><LogOut size={15}/> Sign out</button></div></header>
    <section className="admin-content website-content">
      <div className="admin-page-heading"><div><div className="admin-eyebrow">CENTRAL MANAGEMENT</div><h1>IntentHarbour HQ</h1><p>Your business overview. Choose an area below to manage your operation.</p></div><button className="admin-refresh" onClick={()=>void load(session.token)} disabled={loading}><RefreshCw size={15}/> Refresh</button></div>
      {error&&<div className="admin-error admin-banner" role="alert">{error}</div>}
      <div className="admin-stats website-stats"><div><span>Websites</span><b>{loading?"…":counts.websites}</b><small>{counts.activeWebsites} active</small></div><div><span>Customer leads</span><b>{loading?"…":counts.leads}</b><small>{counts.newLeads} new</small></div><div><span>Suppliers</span><b>{loading?"…":counts.suppliers}</b><small>{counts.activeSuppliers} active</small></div><div><span>Partner enquiries</span><b>{loading?"…":counts.enquiries}</b><small>{counts.newEnquiries} new</small></div></div>
      <div className="website-list-heading"><div><h2>Manage your business</h2><span>Four main areas, one dashboard</span></div></div>
      <div className="website-grid">{sections.map(item=><a key={item.href} href={item.href} className="website-card" style={{textDecoration:"none",color:"inherit",display:"block"}}><div className="website-card-top"><span className="website-card-icon">{item.icon}</span><span className="admin-status status-qualified">{item.count === "" ? "Revenue" : item.count + " records"}</span></div><h2>{item.title}</h2><p>{item.description}</p><div className="website-locations"><small>{item.detail}</small></div><span className="admin-reply-link">Open {item.title} <ArrowRight size={15}/></span></a>)}</div>
      <div className="website-card supplier-portal-shortcut" style={{marginTop:20,display:"flex",alignItems:"center",justifyContent:"space-between",gap:20}}><div><div className="admin-eyebrow">SUPPLIER ACCESS</div><h2 style={{margin:"8px 0"}}>Supplier Portal</h2><p style={{margin:0}}>Open the supplier sign-in area to view assigned customer enquiries.</p></div><a className="admin-primary" href="/supplier" style={{textDecoration:"none",whiteSpace:"nowrap",display:"inline-flex",alignItems:"center",gap:8}}>Open Supplier Portal <ArrowRight size={16}/></a></div><div className="admin-notice"><ShieldCheck size={15}/> Your administrator account controls all websites, suppliers, leads and partnership enquiries.</div>
    </section><footer className="admin-footer"><span>IntentHarbour HQ</span><span><ShieldCheck size={13}/> Restricted administrator access</span></footer>
  </main>;
}
