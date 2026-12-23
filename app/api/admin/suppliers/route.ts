import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
export const dynamic = "force-dynamic";
function getUrl() {
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!raw) throw new Error("Supabase URL is not configured");
  const url = new URL(raw);
  url.pathname = url.pathname.replace(/(?:\/rest\/v1)+\/?$/, "").replace(/\/+$/, "");
  return url.toString().replace(/\/$/, "");
}
async function getAdmin(request: Request) {
  const url = getUrl(), anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const allowed = (process.env.ADMIN_EMAILS || "").split(",").map(v=>v.trim().toLowerCase()).filter(Boolean);
  if (!anon || !service || !allowed.length) throw new Error("Admin access is not configured");
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i,"");
  if (!token) return { response: NextResponse.json({error:"Please sign in."},{status:401}) };
  const verifier = createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data,error}=await verifier.auth.getUser(token);
  if(error || !data.user?.email || !allowed.includes(data.user.email.toLowerCase())) return {response:NextResponse.json({error:"You are not authorised."},{status:403})};
  return {db:createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}})};
}
const fields="id,company_name,contact_name,email,phone,website_url,services,locations,status,notes,created_at,updated_at";
const validStatus=(v:unknown)=>["prospect","active","paused","inactive"].includes(String(v));
export async function GET(request:Request) {
  try {
    const a=await getAdmin(request); if("response" in a)return a.response;
    const [{data:suppliers,error},{data:links,error:linkError},{data:websites,error:websiteError}]=await Promise.all([
      a.db.from("suppliers").select(fields).order("created_at",{ascending:false}),
      a.db.from("supplier_websites").select("supplier_id,website_id"),
      a.db.from("website_projects").select("id,name").order("name")
    ]);
    if(error||linkError||websiteError) {
      console.error("Supplier load failed",{error:error?.message,linkError:linkError?.message,websiteError:websiteError?.message});
      return NextResponse.json({error:"Could not load suppliers. Please run the supplier management SQL setup first."},{status:500});
    }
    return NextResponse.json({suppliers:suppliers||[],links:links||[],websites:websites||[]},{headers:{"Cache-Control":"no-store"}});
  } catch(e) { console.error(e); return NextResponse.json({error:"Admin access is not configured."},{status:503}); }
}
export async function POST(request:Request) {
  try {
    const a=await getAdmin(request); if("response" in a)return a.response;
    const b=await request.json();
    const company_name=typeof b.company_name==="string"?b.company_name.trim().slice(0,160):"";
    const contact_name=typeof b.contact_name==="string"?b.contact_name.trim().slice(0,120):"";
    const email=typeof b.email==="string"?b.email.trim().slice(0,254).toLowerCase():"";
    if(!company_name||!contact_name||!/^\S+@\S+\.\S+$/.test(email))return NextResponse.json({error:"Company name, contact name and a valid email are required."},{status:400});
    const record={company_name,contact_name,email,phone:typeof b.phone==="string"?b.phone.trim().slice(0,50)||null:null,website_url:typeof b.website_url==="string"?b.website_url.trim().slice(0,300)||null:null,services:typeof b.services==="string"?b.services.trim().slice(0,2000):"",locations:typeof b.locations==="string"?b.locations.trim().slice(0,2000):"",status:validStatus(b.status)?b.status:"prospect",notes:typeof b.notes==="string"?b.notes.trim().slice(0,5000):""};
    const {data,error}=await a.db.from("suppliers").insert(record).select(fields).single();
    if(error){console.error(error);return NextResponse.json({error:"Could not save supplier."},{status:500});}
    const ids: string[] = Array.isArray(b.website_ids) ? [...new Set<string>((b.website_ids as unknown[]).filter((x): x is string => typeof x === "string"))] : [];
    if(ids.length){const {error:linkError}=await a.db.from("supplier_websites").insert(ids.map((website_id:string)=>({supplier_id:data.id,website_id})));if(linkError){await a.db.from("suppliers").delete().eq("id",data.id);console.error(linkError);return NextResponse.json({error:"Supplier saved, but website links could not be created. Check the selected websites."},{status:500});}}
    return NextResponse.json({supplier:data},{status:201});
  } catch(e){console.error(e);return NextResponse.json({error:"Could not save supplier."},{status:500});}
}
export async function PATCH(request:Request) {
  try {
    const a=await getAdmin(request); if("response" in a)return a.response;
    const b=await request.json(),id=typeof b.id==="string"?b.id:"";
    const company_name=typeof b.company_name==="string"?b.company_name.trim().slice(0,160):"";
    const contact_name=typeof b.contact_name==="string"?b.contact_name.trim().slice(0,120):"";
    const email=typeof b.email==="string"?b.email.trim().slice(0,254).toLowerCase():"";
    if(!id||!company_name||!contact_name||!/^\S+@\S+\.\S+$/.test(email)||!validStatus(b.status))return NextResponse.json({error:"Valid supplier details and status are required."},{status:400});
    const changes={company_name,contact_name,email,phone:typeof b.phone==="string"?b.phone.trim().slice(0,50)||null:null,website_url:typeof b.website_url==="string"?b.website_url.trim().slice(0,300)||null:null,services:typeof b.services==="string"?b.services.trim().slice(0,2000):"",locations:typeof b.locations==="string"?b.locations.trim().slice(0,2000):"",status:b.status,notes:typeof b.notes==="string"?b.notes.trim().slice(0,5000):"",updated_at:new Date().toISOString()};
    const {data,error}=await a.db.from("suppliers").update(changes).eq("id",id).select(fields).single();
    if(error){console.error(error);return NextResponse.json({error:"Could not update supplier."},{status:500});}
    const ids: string[] = Array.isArray(b.website_ids) ? [...new Set<string>((b.website_ids as unknown[]).filter((x): x is string => typeof x === "string"))] : [];
    const {error:deleteError}=await a.db.from("supplier_websites").delete().eq("supplier_id",id);
    if(deleteError)return NextResponse.json({error:"Supplier updated, but website links could not be refreshed."},{status:500});
    if(ids.length){const {error:insertError}=await a.db.from("supplier_websites").insert(ids.map((website_id:string)=>({supplier_id:id,website_id})));if(insertError)return NextResponse.json({error:"Supplier updated, but one or more website links could not be saved."},{status:500});}
    return NextResponse.json({supplier:data});
  }catch(e){console.error(e);return NextResponse.json({error:"Could not update supplier."},{status:500});}
}
export async function DELETE(request:Request) {
  try {const a=await getAdmin(request);if("response" in a)return a.response;const b=await request.json(),id=typeof b.id==="string"?b.id:"";if(!id)return NextResponse.json({error:"A supplier ID is required."},{status:400});const {error}=await a.db.from("suppliers").delete().eq("id",id);if(error){console.error(error);return NextResponse.json({error:"Could not delete supplier."},{status:500});}return NextResponse.json({success:true});}
  catch(e){console.error(e);return NextResponse.json({error:"Could not delete supplier."},{status:500});}
}
