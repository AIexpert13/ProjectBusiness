"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { RefreshCw, ShieldCheck, ClipboardCheck, AlertTriangle } from "lucide-react";

type Action = { id:string; record_type:string; record_id:string; decision:string; reason:string; reviewed_by:string; reviewed_at:string };
type Candidate = { id:string; record_type:string; created_at:string; status:string; display_name:string; summary:string; latest_action:Action|null };
type Payload = { candidates:Candidate[]; actions:Action[]; generated_at:string };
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
const date=(v:string)=>new Date(v).toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric"});
const labels:Record<string,string>={customer_enquiry:"Customer enquiry",partnership_enquiry:"Partnership enquiry",supplier_prospect:"Supplier prospect"};
const decisionLabels:Record<string,string>={retain:"Retain",approved_for_anonymisation:"Approved for anonymisation",legal_hold:"Legal hold"};

export default function RetentionActionsPage(){
  const [token,setToken]=useState(""),[email,setEmail]=useState("");
  const [data,setData]=useState<Payload|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(""),[saving,setSaving]=useState("");
  const [decisions,setDecisions]=useState<Record<string,string>>({}),[reasons,setReasons]=useState<Record<string,string>>({});
  const load=useCallback(async(t:string)=>{
    if(!t)return;
    setLoading(true);setError("");
    try{const res=await fetch("/api/admin/retention-actions",{headers:{Authorization:"Bearer "+t},cache:"no-store"});const body=await res.json();if(!res.ok)throw new Error(body.error||"Could not load review records.");setData(body);}
    catch(e){setError(e instanceof Error?e.message:"Could not load review records.");}
    finally{setLoading(false);}
  },[]);
  useEffect(()=>{
    let active=true;let sub:{unsubscribe:()=>void}|undefined;
    try{const c=supabase();c.auth.getSession().then(({data,error})=>{if(!active)return;if(error){setError(error.message);setLoading(false);return;}if(data.session){setToken(data.session.access_token);setEmail(data.session.user.email||"");void load(data.session.access_token);}else setLoading(false);}).catch(e=>{if(active){setError(e instanceof Error?e.message:"Unable to check admin session.");setLoading(false);}});
    const {data:listener}=c.auth.onAuthStateChange((_event,s)=>{if(!active)return;setToken(s?.access_token||"");setEmail(s?.user.email||"");if(s)void load(s.access_token);else{setData(null);setLoading(false);}});sub=listener.subscription;
    }catch(e){setError(e instanceof Error?e.message:"Unable to initialise admin session.");setLoading(false);}
    return()=>{active=false;sub?.unsubscribe();};
  },[load]);
  async function save(candidate:Candidate){
    const key=candidate.record_type+":"+candidate.id,decision=decisions[key]||"retain",reason=(reasons[key]||"").trim();
    if(reason.length<10){setError("Please provide a reason of at least 10 characters for each decision.");return;}
    setSaving(key);setError("");
    try{const res=await fetch("/api/admin/retention-actions",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({record_type:candidate.record_type,record_id:candidate.id,decision,reason})});const body=await res.json();if(!res.ok)throw new Error(body.error||"Could not save decision.");await load(token);}
    catch(e){setError(e instanceof Error?e.message:"Could not save decision.");}
    finally{setSaving("");}
  }
  if(!token)return <main className="admin-login-shell"><div className="admin-login-card"><div className="admin-brand-mark">ih</div><div className="admin-eyebrow">INTENTHARBOUR HQ</div><h1>Sign in required</h1><p>Sign in to the main admin dashboard first.</p><a className="admin-primary website-login-link" href="/admin">Go to admin sign in</a></div></main>;
  return <main className="admin-shell">
    <header className="admin-topbar"><a href="/admin" className="admin-brand"><span className="admin-brand-mark">ih</span><span>intent<span>harbour</span><small>HQ / RETENTION ACTIONS</small></span></a><div className="admin-user"><span>{email}</span><a className="website-nav-link" href="/admin">HQ dashboard</a><a className="website-nav-link" href="/admin/retention-review">Retention report</a><button onClick={async()=>{await supabase().auth.signOut();window.location.href="/admin";}}>Sign out</button></div></header>
    <section className="admin-content website-content">
      <div className="admin-page-heading"><div><div className="admin-eyebrow">DATA GOVERNANCE</div><h1>Manual retention decisions</h1><p>Record a reasoned decision for eligible older records.</p></div><button className="admin-refresh" onClick={()=>void load(token)} disabled={loading}><RefreshCw size={15}/> Refresh</button></div>
      <div className="admin-notice" style={{display:"flex",gap:10,alignItems:"flex-start"}}><ShieldCheck size={17}/><span><strong>No source records are changed.</strong> These decisions only create an audit entry. “Approved for anonymisation” is not an anonymisation command. Check supplier, invoice, payment, complaint and legal-hold links before any later action.</span></div>
      {error&&<div className="admin-error admin-banner" role="alert">{error}</div>}
      <div className="admin-stats website-stats"><div><span>Eligible records loaded</span><b>{loading?"…":data?.candidates.length||0}</b><small>Maximum 200 per category</small></div><div><span>Decision history</span><b>{loading?"…":data?.actions.length||0}</b><small>Most recent 1,000 entries</small></div><div><span>Automatic deletion</span><b>No</b><small>Not enabled</small></div><div><span>Last refreshed</span><b style={{fontSize:16}}>{data?date(data.generated_at):"—"}</b></div></div>
      {loading?<div className="admin-empty"><RefreshCw className="spin" size={20}/> Loading review candidates…</div>:!data?.candidates.length?<div className="admin-empty"><ClipboardCheck size={22}/> No eligible records are currently listed. The list includes closed customer enquiries, partnership enquiries and unconverted supplier prospects older than 24 months.</div>:<div className="website-grid">{data.candidates.map(c=>{
        const key=c.record_type+":"+c.id,latest=c.latest_action;
        return <article key={key} className="website-card">
          <div className="website-card-top"><span className="website-card-icon"><ClipboardCheck size={20}/></span><span className="admin-status status-reviewing">{labels[c.record_type]||c.record_type}</span></div>
          <h2>{c.display_name||"Unnamed record"}</h2><p>{c.summary||"No additional summary"}</p>
          <div className="website-locations"><small>Created {date(c.created_at)} · Status: {c.status}</small></div>
          {latest&&<div className="admin-notice" style={{marginTop:12}}><strong>Latest decision: {decisionLabels[latest.decision]||latest.decision}</strong><br/>{latest.reason}<br/><small>{date(latest.reviewed_at)} · {latest.reviewed_by}</small></div>}
          <div style={{display:"grid",gap:9,marginTop:14}}>
            <label className="admin-field"><span>Decision</span><select value={decisions[key]||"retain"} onChange={e=>setDecisions(old=>({...old,[key]:e.target.value}))}><option value="retain">Retain</option><option value="approved_for_anonymisation">Approve for anonymisation</option><option value="legal_hold">Legal hold</option></select></label>
            <label className="admin-field"><span>Reason (required)</span><textarea rows={3} value={reasons[key]||""} onChange={e=>setReasons(old=>({...old,[key]:e.target.value}))} placeholder="Explain why this decision is appropriate…"/></label>
            <button className="admin-primary" onClick={()=>void save(c)} disabled={saving===key}>{saving===key?"Saving…":"Save review decision"}</button>
          </div>
        </article>;
      })}</div>}
      <div className="admin-notice" style={{marginTop:22}}><AlertTriangle size={16}/> This first version deliberately excludes financial records from the action list. It also does not expose customer email addresses or phone numbers. Review any legal or accounting retention obligations separately.</div>
      <div className="website-list-heading"><div><h2>Recent decision history</h2><span>Administrator audit register</span></div></div>
      {data?.actions.slice(0,30).map(a=><div key={a.id} className="website-card" style={{marginBottom:10,display:"flex",justifyContent:"space-between",gap:16,flexWrap:"wrap"}}><div><strong>{labels[a.record_type]||a.record_type}</strong><p style={{margin:"5px 0",fontSize:13}}>{decisionLabels[a.decision]||a.decision} · {a.reason}</p><small>{a.record_id}</small></div><small>{date(a.reviewed_at)} · {a.reviewed_by}</small></div>)}
    </section><footer className="admin-footer"><span>IntentHarbour HQ</span><span><ShieldCheck size={13}/> Restricted administrator access</span></footer>
  </main>;
}
