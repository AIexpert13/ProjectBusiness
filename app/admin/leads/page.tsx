"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { ArrowLeft, Plus, RefreshCw, Save, Search, X } from "lucide-react";

type Website = { id: string; name: string };
type SupplierOption = { id: string; company_name: string; status: string };
type Lead = {
  id: string; website_id: string | null; customer_name: string; business_name: string | null; email: string;
  phone: string | null; service_required: string; location: string | null; message: string; source: string;
  status: "new" | "reviewing" | "contacted" | "qualified" | "assigned" | "sent_to_supplier" | "converted" | "won" | "rejected" | "duplicate" | "lost";
  supplier_name: string | null; supplier_id: string | null; estimated_value: number | null; consent_to_share: boolean; created_at: string;
  supplier_progress: { status: "received" | "contacted" | "quotation_sent" | "won" | "lost"; supplier_note: string | null; updated_at: string } | null;
  revenue_entry: { amount: number; currency: string; entry_status: "pending" | "invoiced" | "paid" | "void"; created_at: string } | null;
};
type Draft = { website_id: string; customer_name: string; business_name: string; email: string; phone: string; service_required: string; location: string; message: string; estimated_value: string; consent_to_share: boolean };
type SupplierMatch = { id: string; company_name: string; score: number; reasons: string[]; service_match: boolean; location_match: boolean; website_linked: boolean; score_breakdown?: { service: number; location: number; website: number; service_required: string; supplier_services: string; lead_location: string; supplier_locations: string; lead_website_id: string | null; website_linked: boolean } };
const empty: Draft = { website_id: "", customer_name: "", business_name: "", email: "", phone: "", service_required: "", location: "", message: "", estimated_value: "", consent_to_share: false };
const labels: Record<Lead["status"], string> = { new: "New", reviewing: "Reviewing", contacted: "Contacted", qualified: "Qualified", assigned: "Assigned", sent_to_supplier: "Sent to supplier", converted: "Converted", won: "Won", rejected: "Rejected", duplicate: "Duplicate", lost: "Lost" };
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
export default function LeadsPage() {
  const [token,setToken] = useState(""), [email,setEmail] = useState("");
  const [leads,setLeads] = useState<Lead[]>([]), [websites,setWebsites] = useState<Website[]>([]), [suppliers,setSuppliers] = useState<SupplierOption[]>([]);
  const [draft,setDraft] = useState<Draft>(empty), [showForm,setShowForm] = useState(false);
  const [loading,setLoading] = useState(true), [saving,setSaving] = useState(false);
  const [matches,setMatches] = useState<Record<string,{items:SupplierMatch[];consent:boolean}>>({});
  const [matchingLead,setMatchingLead] = useState("");
  const [assigningLead,setAssigningLead] = useState("");
  const [distributingLead,setDistributingLead] = useState("");
  const [error,setError] = useState(""), [notice,setNotice] = useState(""), [search,setSearch] = useState("");
  const request = useCallback(async (path: string, init: RequestInit = {}) => {
    const response = await fetch(path,{...init,headers:{"Content-Type":"application/json",Authorization:`Bearer ${token}`,...(init.headers||{})},cache:"no-store"});
    const result = await response.json(); if(!response.ok) throw new Error(result.error || "Request failed."); return result;
  },[token]);
  const load = useCallback(async () => {
    if(!token) return; setLoading(true); setError("");
    try { const [a,b,d] = await Promise.all([request("/api/admin/leads"),request("/api/admin/websites"),request("/api/admin/suppliers")]); setLeads(a.leads||[]); setWebsites(b.websites||[]); setSuppliers(d.suppliers||[]); }
    catch(e) { setError(e instanceof Error?e.message:"Could not load leads."); }
    finally { setLoading(false); }
  },[request,token]);
  useEffect(()=>{ const c=supabase(); c.auth.getSession().then(({data})=>{if(data.session){setToken(data.session.access_token);setEmail(data.session.user.email||"");}else setLoading(false);}); const {data:sub}=c.auth.onAuthStateChange((_event,s)=>{setToken(s?.access_token||"");setEmail(s?.user.email||"");if(!s)setLoading(false);}); return ()=>sub.subscription.unsubscribe();},[]);
  useEffect(()=>{if(token) void load();},[token,load]);
  const visible = useMemo(()=>{const q=search.trim().toLowerCase();return leads.filter(l=>!q||[l.customer_name,l.business_name,l.email,l.service_required,l.location,l.supplier_name].join(" ").toLowerCase().includes(q));},[leads,search]);
  function updateDraft(k:keyof Draft,v:string|boolean){setDraft(d=>({...d,[k]:v}));}
  async function submit(e:FormEvent){e.preventDefault();setSaving(true);setError("");setNotice("");try{const r=await request("/api/admin/leads",{method:"POST",body:JSON.stringify(draft)});setLeads(items=>[r.lead,...items]);setDraft(empty);setShowForm(false);setNotice("Lead added successfully.");}catch(err){setError(err instanceof Error?err.message:"Could not save lead.");}finally{setSaving(false);}}
  async function findMatches(id:string){
    setMatchingLead(id);setError("");setNotice("");
    try{
      const result=await request(`/api/admin/lead-matches?lead_id=${encodeURIComponent(id)}`);
      setMatches(current=>({...current,[id]:{items:result.matches||[],consent:!!result.consent_to_share}}));
      if(!(result.matches||[]).length)setNotice("No active suppliers matched this lead's service yet. Check supplier services and coverage in Supplier Management.");
    }catch(err){setError(err instanceof Error?err.message:"Could not find matching suppliers.");}
    finally{setMatchingLead("");}
  }
  async function assignMatch(leadId:string,supplier:SupplierMatch){
    setAssigningLead(leadId);setError("");setNotice("");
    try{
      const current=leads.find(l=>l.id===leadId);
      if(!current) throw new Error("This lead could not be found. Refresh the page and try again.");
      const result=await request("/api/admin/leads",{method:"PATCH",body:JSON.stringify({id:leadId,status:"assigned",supplier_id:supplier.id,supplier_name:supplier.company_name,estimated_value:current.estimated_value})});
      setLeads(items=>items.map(l=>l.id===leadId?result.lead:l));
      setNotice(supplier.company_name+" assigned successfully.");
    }catch(err){
      setError(err instanceof Error?err.message:"Could not assign this supplier. Please try again.");
    }finally{
      setAssigningLead("");
    }
  }
  async function distributeLead(lead:Lead){
    if(!lead.supplier_id){setError("Assign a supplier before sending this lead.");return;}
    if(!lead.consent_to_share){setError("Customer sharing consent is required before sending this lead.");return;}
    setDistributingLead(lead.id);setError("");setNotice("");
    try{
      const result=await request("/api/admin/leads",{method:"PATCH",body:JSON.stringify({id:lead.id,status:"sent_to_supplier",supplier_id:lead.supplier_id,supplier_name:lead.supplier_name,estimated_value:lead.estimated_value})});
      setLeads(items=>items.map(item=>item.id===lead.id?result.lead:item));
      setNotice("Lead sent to "+(lead.supplier_name||"the assigned supplier")+". It is now visible in their Supplier Portal. "+(result.notification?.message||""));
    }catch(err){setError(err instanceof Error?err.message:"Could not send this lead to the supplier.");}
    finally{setDistributingLead("");}
  }
  async function updateLead(id:string,changes:Partial<Lead>){const current=leads.find(l=>l.id===id);if(!current)return;setError("");try{const r=await request("/api/admin/leads",{method:"PATCH",body:JSON.stringify({id,status:changes.status||current.status,supplier_name:changes.supplier_name!==undefined?changes.supplier_name:current.supplier_name,supplier_id:changes.supplier_id!==undefined?changes.supplier_id:current.supplier_id,estimated_value:changes.estimated_value??current.estimated_value})});setLeads(items=>items.map(l=>l.id===id?r.lead:l));setNotice("Lead updated.");}catch(err){setError(err instanceof Error?err.message:"Could not update lead.");}}
  if(!token)return <main className="admin-login-shell"><div className="admin-login-card"><div className="admin-brand-mark">ih</div><div className="admin-eyebrow">INTENTHARBOUR HQ</div><h1>Sign in required</h1><p>Sign in to the main admin dashboard first.</p><a className="admin-primary website-login-link" href="/admin">Go to admin sign in</a></div></main>;
  return <main className="admin-shell">
    <header className="admin-topbar"><a href="/admin" className="admin-brand"><span className="admin-brand-mark">ih</span><span>intent<span>harbour</span><small>HQ / LEAD MANAGEMENT</small></span></a><div className="admin-user"><span>{email}</span><a className="website-nav-link" href="/admin">HQ dashboard</a><button onClick={async()=>{await supabase().auth.signOut();window.location.href="/admin";}}>Sign out</button></div></header>
    <section className="admin-content website-content">
      <div className="admin-page-heading"><div><div className="admin-eyebrow">CUSTOMER ENQUIRIES</div><h1>Lead management</h1><p>Capture leads manually now and receive enquiries from your niche websites through the lead capture endpoint.</p></div><button className="admin-primary website-add-button" onClick={()=>{setShowForm(true);setError("");setNotice("");}}><Plus size={16}/> Add lead</button></div>
      <div className="admin-stats website-stats"><div><span>Total leads</span><b>{leads.length}</b><small>All websites</small></div><div><span>New</span><b>{leads.filter(l=>l.status==="new").length}</b><small>Awaiting review</small></div><div><span>Qualified</span><b>{leads.filter(l=>l.status==="qualified").length}</b><small>Potential opportunities</small></div><div><span>Won</span><b>{leads.filter(l=>l.status==="won").length}</b><small>Converted leads</small></div></div>
      {error&&<div className="admin-error admin-banner" role="alert">{error}</div>}{notice&&<div className="admin-notice">{notice}</div>}
      {showForm&&<form className="website-form" onSubmit={submit}><div className="website-form-heading"><div><div className="admin-eyebrow">MANUAL ENTRY</div><h2>Add a customer lead</h2></div><button type="button" className="admin-close-detail" onClick={()=>setShowForm(false)} aria-label="Close"><X size={18}/></button></div>
        <div className="website-form-grid">
          <label>Customer name<input required maxLength={120} value={draft.customer_name} onChange={e=>updateDraft("customer_name",e.target.value)}/></label>
          <label>Email address<input required type="email" value={draft.email} onChange={e=>updateDraft("email",e.target.value)}/></label>
          <label>Business name (optional)<input value={draft.business_name} onChange={e=>updateDraft("business_name",e.target.value)}/></label>
          <label>Phone (optional)<input value={draft.phone} onChange={e=>updateDraft("phone",e.target.value)}/></label>
          <label>Service required<input required value={draft.service_required} onChange={e=>updateDraft("service_required",e.target.value)} placeholder="e.g. Pallet racking installation"/></label>
          <label>Location<input value={draft.location} onChange={e=>updateDraft("location",e.target.value)} placeholder="Town or postcode"/></label>
          <label>Website<select value={draft.website_id} onChange={e=>updateDraft("website_id",e.target.value)}><option value="">Not linked to a website</option>{websites.map(w=><option key={w.id} value={w.id}>{w.name}</option>)}</select></label>
          <label>Estimated value (£)<input type="number" min="0" step="0.01" value={draft.estimated_value} onChange={e=>updateDraft("estimated_value",e.target.value)}/></label>
          <label className="website-notes-field">Enquiry details<textarea rows={3} value={draft.message} onChange={e=>updateDraft("message",e.target.value)}/></label>
          <label className="website-notes-field" style={{display:"flex",alignItems:"flex-start",gap:10,lineHeight:1.5}}><input type="checkbox" required checked={draft.consent_to_share} onChange={e=>updateDraft("consent_to_share",e.target.checked)} style={{width:18,height:18,marginTop:2,flexShrink:0}}/><span>I confirm that the customer has explicitly agreed to their enquiry details being shared with a relevant supplier.</span></label>
        </div><div className="website-form-actions"><button type="button" className="website-cancel" onClick={()=>setShowForm(false)}>Cancel</button><button className="admin-primary" disabled={saving}><Save size={15}/>{saving?"Saving…":"Save lead"}</button></div>
      </form>}
      <div className="website-list-heading"><div><h2>All leads</h2><span>{visible.length} records</span></div><div style={{display:"flex",gap:12,alignItems:"center"}}><div className="admin-search"><Search size={16}/><input aria-label="Search leads" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search leads"/></div><button className="admin-refresh" onClick={()=>void load()} disabled={loading}><RefreshCw size={15}/> Refresh</button></div></div>
      {loading?<div className="admin-empty"><RefreshCw className="spin" size={20}/> Loading leads…</div>:visible.length===0?<div className="website-empty"><h2>No customer leads yet</h2><p>Add a lead manually, or connect a website enquiry form to <code>/api/leads</code>.</p><button className="admin-primary" onClick={()=>setShowForm(true)}><Plus size={15}/> Add your first lead</button></div>:<div className="admin-enquiry-list">{visible.map(l=><article className="website-card" key={l.id}><div className="website-card-top"><span className="website-card-icon">↗</span><span className={"admin-status status-"+(l.status==="new"?"new":l.status==="won"?"qualified":l.status==="lost"?"closed":"contacted")}>{labels[l.status]}</span></div><h2>{l.customer_name}</h2><p className="website-industry">{l.service_required}{l.location? " · "+l.location:""}</p><p><a href={"mailto:"+l.email}>{l.email}</a>{l.phone?" · "+l.phone:""}</p><p className="website-notes">Website: {websites.find(w=>w.id===l.website_id)?.name||"Not linked"} · Source: {l.source}</p>
      {l.supplier_progress&&<section style={{margin:"14px 0",padding:"16px 18px",background:"#f5f8f5",border:"1px solid #dce6df",borderRadius:12}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:10,flexWrap:"wrap"}}>
          <strong style={{fontSize:14,color:"#263b30"}}>Supplier progress</strong>
          <span style={{fontSize:12,fontWeight:700,padding:"5px 9px",borderRadius:20,background:"#e4eee7",color:"#315b43"}}>{({received:"Received",contacted:"Contacted customer",quotation_sent:"Quotation sent",won:"Won",lost:"Lost"} as Record<string,string>)[l.supplier_progress.status]||l.supplier_progress.status}</span>
        </div>
        {l.supplier_progress.supplier_note&&<p style={{margin:"10px 0 6px",fontSize:14,color:"#46534b",whiteSpace:"pre-wrap"}}>{l.supplier_progress.supplier_note}</p>}
        <small style={{color:"#718078"}}>Last updated by supplier: {new Date(l.supplier_progress.updated_at).toLocaleString("en-GB")}</small>
      </section>}
      {!l.supplier_progress&&l.status==="sent_to_supplier"&&<p style={{margin:"12px 0",fontSize:13,color:"#8a6a36"}}>Awaiting the supplier's first progress update.</p>}
      {l.revenue_entry&&<section style={{margin:"14px 0",padding:"16px 18px",background:"#f7f5ef",border:"1px solid #e8dfca",borderRadius:12}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:10,flexWrap:"wrap"}}>
          <strong style={{fontSize:14,color:"#433a28"}}>Qualified lead fee</strong>
          <span style={{fontSize:12,fontWeight:700,padding:"5px 9px",borderRadius:20,background:l.revenue_entry.entry_status==="paid"?"#e4eee7":l.revenue_entry.entry_status==="void"?"#f3e8e6":"#f4ead4",color:l.revenue_entry.entry_status==="paid"?"#315b43":l.revenue_entry.entry_status==="void"?"#8a4138":"#795b20"}}>{l.revenue_entry.entry_status.toUpperCase()}</span>
        </div>
        <div style={{fontSize:24,fontWeight:750,color:"#263b30",marginTop:8}}>{new Intl.NumberFormat("en-GB",{style:"currency",currency:l.revenue_entry.currency}).format(l.revenue_entry.amount)}</div>
        <small style={{color:"#718078"}}>Recorded {new Date(l.revenue_entry.created_at).toLocaleString("en-GB")}</small>
      </section>}
      <div className="website-form-grid"><label>Status<select value={l.status} onChange={e=>void updateLead(l.id,{status:e.target.value as Lead["status"]})}>{Object.entries(labels).map(([v,label])=><option key={v} value={v}>{label}</option>)}</select></label><label>Assigned supplier<select value={l.supplier_id||""} onChange={e=>{const selected=suppliers.find(s=>s.id===e.target.value);void updateLead(l.id,{supplier_id:e.target.value||null,supplier_name:selected?.company_name||null});}}><option value="">Not assigned</option>{suppliers.filter(s=>s.status==="active").map(s=><option key={s.id} value={s.id}>{s.company_name}</option>)}</select></label></div><div style={{marginTop:14,display:"flex",alignItems:"center",gap:12,flexWrap:"wrap"}}>{l.status==="sent_to_supplier"?<span className="admin-notice">Sent to supplier</span>:<button type="button" className="admin-primary" disabled={!l.supplier_id||!l.consent_to_share||distributingLead===l.id} onClick={()=>void distributeLead(l)}><Save size={14}/>{distributingLead===l.id?"Sending…":"Send to supplier"}</button>}{!l.consent_to_share&&<small style={{color:"#a15b25"}}>Customer sharing consent required before distribution.</small>}</div><div style={{marginTop:14,display:"flex",alignItems:"center",gap:12,flexWrap:"wrap"}}><button type="button" className="admin-refresh" onClick={()=>void findMatches(l.id)} disabled={matchingLead===l.id}><Search size={15}/>{matchingLead===l.id?"Finding matches…":"Find matching suppliers"}</button>{!l.consent_to_share&&<small style={{color:"#a15b25"}}>Customer sharing consent not recorded. Supplier portal access remains blocked.</small>}</div>{matches[l.id]&&<div style={{marginTop:14,padding:14,border:"1px solid #dfe5e1",borderRadius:10}}><strong>Suggested suppliers</strong>{matches[l.id].items.length===0?<p>No active suppliers match the service details yet.</p>:matches[l.id].items.map(s=><div key={s.id} style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,padding:"12px 0",borderBottom:"1px solid #edf0ee",flexWrap:"wrap"}}><div><b>{s.company_name}</b><div style={{fontSize:13,color:"#66736d",marginTop:4}}>{s.reasons.join(" · ")} · Match score {s.score}/100{ s.score_breakdown ? <div style={{marginTop:6,fontSize:12,lineHeight:1.6}}>Score breakdown: Service {s.score_breakdown.service}/60 · Location {s.score_breakdown.location}/35 · Website {s.score_breakdown.website}/5<br/>Compared: “{s.score_breakdown.service_required}” against “{s.score_breakdown.supplier_services}”; “{s.score_breakdown.lead_location}” against “{s.score_breakdown.supplier_locations}”</div> : null}</div></div><button type="button" className="admin-primary" disabled={assigningLead===l.id} onClick={()=>void assignMatch(l.id,s)}><Save size={14}/>{assigningLead===l.id?"Assigning…":"Assign supplier"}</button></div>)}<small style={{display:"block",marginTop:10}}>Assignment is an internal step. Customer details remain hidden from the supplier until valid sharing consent is recorded.</small></div>}<small>{new Date(l.created_at).toLocaleString("en-GB")}</small></article>)}</div>}
    </section><footer className="admin-footer"><span>IntentHarbour HQ</span><span>Lead management</span></footer>
  </main>;
}
