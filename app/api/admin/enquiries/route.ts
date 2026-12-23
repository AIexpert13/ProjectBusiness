import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

const getSupabaseUrl = () => {
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!raw) throw new Error("Supabase URL is not configured");
  const url = new URL(raw);
  url.pathname = url.pathname.replace(/(?:\/rest\/v1)+\/?$/, "").replace(/\/+$/, "");
  return url.toString().replace(/\/$/, "");
};

async function getAdmin(request: Request) {
  const url = getSupabaseUrl();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const allowedEmails = (process.env.ADMIN_EMAILS || "").split(",").map(value => value.trim().toLowerCase()).filter(Boolean);
  if (!anonKey || !serviceKey || allowedEmails.length === 0) {
    throw new Error("Admin access is not configured. Set ADMIN_EMAILS in the deployment environment.");
  }
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return { response: NextResponse.json({ error: "Please sign in to continue." }, { status: 401 }) };
  const verifier = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await verifier.auth.getUser(token);
  const email = data.user?.email?.toLowerCase();
  if (error || !email || !allowedEmails.includes(email)) {
    return { response: NextResponse.json({ error: "You are not authorised to access this dashboard." }, { status: 403 }) };
  }
  const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  return { db };
}

export async function GET(request: Request) {
  try {
    const access = await getAdmin(request);
    if ("response" in access) return access.response;
    const { data, error } = await access.db.from("partner_enquiries")
      .select("id, contact_name, business_name, email, phone, industry_services, message, source, status, created_at")
      .order("created_at", { ascending: false });
    if (error) {
      console.error("Admin enquiry list failed", { code: error.code, message: error.message });
      return NextResponse.json({ error: "Could not load enquiries." }, { status: 500 });
    }
    return NextResponse.json({ enquiries: data || [] }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Admin enquiry access failed", error);
    return NextResponse.json({ error: "Admin access is not configured. Check the deployment settings." }, { status: 503 });
  }
}

export async function PATCH(request: Request) {
  try {
    const access = await getAdmin(request);
    if ("response" in access) return access.response;
    const body = await request.json();
    const id = typeof body.id === "string" ? body.id : "";
    const status = typeof body.status === "string" ? body.status : "";
    if (!id || !["new", "contacted", "qualified", "closed"].includes(status)) {
      return NextResponse.json({ error: "A valid enquiry and status are required." }, { status: 400 });
    }
    const { data, error } = await access.db.from("partner_enquiries")
      .update({ status })
      .eq("id", id)
      .select("id, status")
      .single();
    if (error) {
      console.error("Admin enquiry status update failed", { code: error.code, message: error.message });
      return NextResponse.json({ error: "Could not update this enquiry." }, { status: 500 });
    }
    return NextResponse.json({ enquiry: data });
  } catch (error) {
    console.error("Admin enquiry update failed", error);
    return NextResponse.json({ error: "Could not update this enquiry." }, { status: 500 });
  }
}
