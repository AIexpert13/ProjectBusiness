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
export async function POST(request: Request) {
  try {
    const body = await request.json();
    // Honeypot field for basic automated-spam filtering.
    if (typeof body.website_url === "string" && body.website_url.trim()) return NextResponse.json({ success: true });
    const customer_name = typeof body.customer_name === "string" ? body.customer_name.trim().slice(0,120) : "";
    const email = typeof body.email === "string" ? body.email.trim().slice(0,254).toLowerCase() : "";
    const service_required = typeof body.service_required === "string" ? body.service_required.trim().slice(0,200) : "";
    if (!customer_name || !/^\S+@\S+\.\S+$/.test(email) || !service_required) return NextResponse.json({ error: "Please provide your name, a valid email and the service you need." }, { status: 400 });
    if (body.consent_to_share !== true) return NextResponse.json({ error: "Please confirm that your enquiry can be shared with a relevant service provider so they can respond." }, { status: 400 });
    const url = getUrl(), key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!key) throw new Error("Lead capture is not configured");
    const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const record = {
      website_id: typeof body.website_id === "string" && body.website_id ? body.website_id : null,
      customer_name, email, service_required, job_description: service_required, consent_to_share: true,
      business_name: typeof body.business_name === "string" ? body.business_name.trim().slice(0,160) || null : null,
      phone: typeof body.phone === "string" ? body.phone.trim().slice(0,40) || null : null,
      location: typeof body.location === "string" ? body.location.trim().slice(0,160) || null : null,
      message: typeof body.message === "string" ? body.message.trim().slice(0,5000) : "",
      source: typeof body.source === "string" ? body.source.trim().slice(0,160) || "website" : "website",
      status: "new"
    };
    const { error } = await db.from("leads").insert(record);
    if (error) { console.error("Public lead capture failed", { code: error.code, message: error.message }); return NextResponse.json({ error: "We couldn't submit your enquiry just now. Please try again shortly." }, { status: 500 }); }
    return NextResponse.json({ success: true }, { status: 201 });
  } catch (error) { console.error("Public lead capture failed", error); return NextResponse.json({ error: "We couldn't submit your enquiry just now. Please try again shortly." }, { status: 500 }); }
}
