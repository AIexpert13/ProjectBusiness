"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { RefreshCw, Printer, FileText } from "lucide-react";

type Supplier = { id:string; company_name:string; email:string|null; status:string };
type Entry = { id:string; supplier_id:string; entry_type:string; description:string; amount:number; currency:string; period_start:string|null; period_end:string|null; entry_status:string; created_at:string; invoice_id:string|null };
type Payment = { id:string; amount:number; payment_date:string; payment_method:string; payment_reference:string|null };
type Invoice = { id:string; supplier_id:string; invoice_number:string; invoice_date:string; due_date:string; total:number; amount_paid:number; balance_due:number; status:string; supplier_invoice_payments:Payment[] };
type Term = { supplier_id:string; monthly_fee:number; qualified_lead_fee:number; currency:string; billing_start_date:string|null; billing_status:string };
type Data = { suppliers:Supplier[]; terms:Term[]; entries:Entry[]; invoices:Invoice[] };
let client: SupabaseClient | null = null;
function supabase() {
  if (!client) {
    const raw=process.env.NEXT_PUBLIC_SUPABASE_URL, key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if(!raw||!key) throw new Error("Supabase is not configured.");
    const url=new URL(raw); url.pathname=url.pathname.replace(/(?:\/rest\/v1)+\/?$/,"").replace(/\/+$/,"");
    client=createClient(url.toString().replace(/\/$/,""),key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
  }
  return client;
}
const money=(v:number)=>new Intl.NumberFormat("en-GB",{style:"currency",currency:"GBP"}).format(Number(v||0));
const date=(v:string|null)=>v?new Date(v+"T00:00:00").toLocaleDateString("en-GB"):"Not set";

export default function SupplierStatementsPage(){
  const [token,setToken]=useState(""),[email,setEmail]=useState("");
  const [data,setData]=useState<Data>({suppliers:[],terms:[],entries:[],invoices:[]});
  const [selected,setSelected]=useState(""),[loading,setLoading]=useState(true),[error,setError]=useState("");
  const load=useCallback(async()=>{
    if(!token)return;
    setLoading(true);setError("");
    try{
      const response=await fetch("/api/admin/supplier-statements",{headers:{Authorization:"Bearer "+token},cache:"no-store"});
      const result=await response.json();
      if(!response.ok)throw new Error(result.error||"Could not load statements.");
      setData({suppliers:result.suppliers||[],terms:result.terms||[],entries:result.entries||[],invoices:result.invoices||[]});
      setSelected(current=>current||result.suppliers?.[0]?.id||"");
    }catch(e){setError(e instanceof Error?e.message:"Could not load supplier statements.");}
    finally{setLoading(false);}
  },[token]);
  useEffect(()=>{
    let active=true;let subscription:{unsubscribe:()=>void}|undefined;
    try{
      const c=supabase();
      c.auth.getSession().then(({data,error})=>{if(!active)return;if(error){setError(error.message);setLoading(false);return;}if(data.session){setToken(data.session.access_token);setEmail(data.session.user.email||"");}else setLoading(false);}).catch(e=>{if(active){setError(e instanceof Error?e.message:"Unable to check session.");setLoading(false);}});
      const {data:listener}=c.auth.onAuthStateChange((_event,s)=>{if(!active)return;setToken(s?.access_token||"");setEmail(s?.user.email||"");if(!s)setLoading(false);});
      subscription=listener.subscription;
    }catch(e){setError(e instanceof Error?e.message:"Unable to initialise admin session.");setLoading(false);}
    return()=>{active=false;subscription?.unsubscribe();};
  },[]);
  useEffect(()=>{if(token)void load();},[token,load]);
  const printStatement=()=>{const card=document.querySelector(".statement-card");card?.classList.add("printing");const cleanup=()=>card?.classList.remove("printing");window.addEventListener("afterprint",cleanup,{once:true});window.print();};
  const supplier=data.suppliers.find(s=>s.id===selected);
  const terms=data.terms.find(t=>t.supplier_id===selected);
  const entries=useMemo(()=>data.entries.filter(e=>e.supplier_id===selected),[data.entries,selected]);
  const invoices=useMemo(()=>data.invoices.filter(i=>i.supplier_id===selected),[data.invoices,selected]);
  const totals=useMemo(()=>({
    charged:entries.reduce((n,e)=>n+Number(e.amount),0),
    paid:entries.filter(e=>e.entry_status==="paid").reduce((n,e)=>n+Number(e.amount),0),
    pending:entries.filter(e=>e.entry_status==="pending").reduce((n,e)=>n+Number(e.amount),0),
    invoiced:entries.filter(e=>e.entry_status==="invoiced").reduce((n,e)=>n+Number(e.amount),0),
    invoicedTotal:invoices.reduce((n,i)=>n+Number(i.total),0),
    payments:invoices.reduce((n,i)=>n+Number(i.amount_paid||0),0),
    balance:invoices.reduce((n,i)=>n+Number(i.balance_due??(Number(i.total)-Number(i.amount_paid||0))),0)
  }),[entries,invoices]);
  if(!token)return <main className="admin-login-shell"><div className="admin-login-card"><div className="admin-brand-mark">ih</div><div className="admin-eyebrow">INTENTHARBOUR HQ</div><h1>Sign in required</h1><p>Sign in to the main admin dashboard first.</p><a className="admin-primary website-login-link" href="/admin">Go to admin sign in</a></div></main>;
  return <main className="admin-shell">
    <header className="admin-topbar"><a href="/admin" className="admin-brand"><span className="admin-brand-mark">ih</span><span>intent<span>harbour</span><small>HQ / SUPPLIER STATEMENTS</small></span></a><div className="admin-user"><span>{email}</span><a className="website-nav-link" href="/admin">HQ dashboard</a><button onClick={async()=>{await supabase().auth.signOut();window.location.href="/admin";}}>Sign out</button></div></header>
    <section className="admin-content website-content">
      <div className="admin-page-heading"><div><div className="admin-eyebrow">SUPPLIER ACCOUNTS</div><h1>Supplier account statements</h1><p>Review charges, invoices, payments and balances for each supplier.</p></div><div className="revenue-heading-actions"><button className="admin-refresh" onClick={printStatement}><Printer size={15}/> Print statement</button><button className="admin-refresh" onClick={()=>void load()} disabled={loading}><RefreshCw size={15}/> Refresh</button></div></div>
      {error&&<div className="admin-error admin-banner" role="alert">{error}</div>}
      <div className="invoice-create-panel no-print"><label>Select supplier<select value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Choose supplier</option>{data.suppliers.map(s=><option key={s.id} value={s.id}>{s.company_name}</option>)}</select></label></div>
      {loading?<div className="admin-empty"><RefreshCw className="spin" size={20}/> Loading supplier statements…</div>:!supplier?<div className="website-empty"><h2>No supplier selected</h2><p>Add a supplier to view an account statement.</p></div>:<>
        <article className="invoice-card statement-card">
          <div className="invoice-print-brand"><span className="admin-brand-mark">ih</span><div><b>IntentHarbour</b><small>SUPPLIER ACCOUNT STATEMENT</small></div></div>
          <div className="invoice-card-main"><div><span className="admin-eyebrow">ACCOUNT HOLDER</span><h3>{supplier.company_name}</h3><p>{supplier.email||"No email on record"}</p><p>Account status: {supplier.status}</p></div><FileText size={30}/></div>
          <div className="invoice-meta-grid"><div><small>MONTHLY WEBSITE FEE</small><b>{money(Number(terms?.monthly_fee||0))}</b></div><div><small>QUALIFIED LEAD FEE</small><b>{money(Number(terms?.qualified_lead_fee||0))}</b></div><div><small>BILLING START DATE</small><b>{date(terms?.billing_start_date||null)}</b></div><div><small>BILLING STATUS</small><b>{terms?.billing_status||"Not configured"}</b></div></div>
          <div className="revenue-stats statement-stats"><div><span>All recorded charges</span><b>{money(totals.charged)}</b><small>Excludes void charges</small></div><div><span>Paid charges</span><b>{money(totals.paid)}</b><small>Marked paid in ledger</small></div><div><span>Pending charges</span><b>{money(totals.pending)}</b><small>Not yet invoiced</small></div><div><span>Invoiced charges</span><b>{money(totals.invoiced)}</b><small>Awaiting payment</small></div></div>
          <div className="revenue-section-heading"><div><h2>Charge history</h2><p>Monthly website fees and supplier-accepted qualified leads.</p></div></div>
          {entries.length===0?<p>No charges recorded for this supplier.</p>:<div className="revenue-table-wrap"><table className="revenue-table"><thead><tr><th>Date</th><th>Charge</th><th>Billing period</th><th>Amount</th><th>Status</th></tr></thead><tbody>{entries.map(e=><tr key={e.id}><td>{date(e.created_at.slice(0,10))}</td><td>{e.entry_type==="monthly_fee"?"Monthly website fee":"Qualified lead fee"}<small>{e.description}</small></td><td>{e.period_start?date(e.period_start)+" to "+date(e.period_end):"One-off lead charge"}</td><td className="revenue-amount">{money(Number(e.amount))}</td><td>{e.entry_status.toUpperCase()}</td></tr>)}</tbody></table></div>}
          <div className="revenue-section-heading"><div><h2>Invoice history</h2><p>Invoices issued and payments recorded against them.</p></div></div>
          {invoices.length===0?<p>No invoices recorded for this supplier.</p>:<div className="revenue-table-wrap"><table className="revenue-table"><thead><tr><th>Invoice</th><th>Invoice date</th><th>Due date</th><th>Total</th><th>Paid</th><th>Balance</th><th>Status</th></tr></thead><tbody>{invoices.map(i=><tr key={i.id}><td><strong>{i.invoice_number}</strong></td><td>{date(i.invoice_date)}</td><td>{date(i.due_date)}</td><td>{money(Number(i.total))}</td><td>{money(Number(i.amount_paid||0))}</td><td>{money(Number(i.balance_due??(Number(i.total)-Number(i.amount_paid||0))))}</td><td>{i.status.toUpperCase()}</td></tr>)}</tbody></table></div>}
          <div className="revenue-section-heading"><div><h2>Payment history</h2><p>Payments recorded against supplier invoices.</p></div></div>
          {invoices.flatMap(i=>(i.supplier_invoice_payments||[]).map(p=>({...p,invoice_number:i.invoice_number}))).length===0?<p>No payments recorded.</p>:<div className="revenue-table-wrap"><table className="revenue-table"><thead><tr><th>Date</th><th>Invoice</th><th>Method</th><th>Reference</th><th>Amount</th></tr></thead><tbody>{invoices.flatMap(i=>(i.supplier_invoice_payments||[]).map(p=>({...p,invoice_number:i.invoice_number}))).sort((a,b)=>a.payment_date.localeCompare(b.payment_date)).map(p=><tr key={p.id}><td>{date(p.payment_date)}</td><td>{p.invoice_number}</td><td>{p.payment_method.replace("_"," ")}</td><td>{p.payment_reference||"Not supplied"}</td><td className="revenue-amount">{money(Number(p.amount))}</td></tr>)}</tbody></table></div>}
          <div className="invoice-total-row"><span>Total invoiced</span><b>{money(totals.invoicedTotal)}</b></div><div className="invoice-total-row"><span>Total payments received</span><b>{money(totals.payments)}</b></div><div className="invoice-total-row"><span>Outstanding invoice balance</span><b>{money(totals.balance)}</b></div>
          <p className="revenue-footnote">This statement reflects charges and payments recorded in IntentHarbour. It is an administrative account record, not a bank statement or proof of funds received independently.</p>
        </article>
      </>}
    </section><footer className="admin-footer"><span>IntentHarbour HQ</span><span>Supplier account statements</span></footer>
    <style jsx global>{`@media print {body *{visibility:hidden!important}.statement-card.printing,.statement-card.printing *{visibility:visible!important}.statement-card.printing{display:block!important;position:absolute;left:0;top:0;width:100%;margin:0;padding:0;border:0;background:#fff;box-shadow:none}.no-print,.admin-topbar,.admin-footer,.admin-page-heading .revenue-heading-actions{display:none!important}.admin-shell,.admin-content{padding:0!important;margin:0!important}.statement-card{break-inside:auto}.revenue-table-wrap{overflow:visible!important}.revenue-table{min-width:0!important;width:100%!important}body{background:#fff!important}}`}</style>
  </main>;
}
