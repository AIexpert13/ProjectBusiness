import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const cleanText = (value: unknown, max: number) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const contactName = cleanText(body.contactName, 100);
    const businessName = cleanText(body.businessName, 150);
    const email = cleanText(body.email, 254).toLowerCase();
    const phone = cleanText(body.phone, 40) || null;
    const industryServices = cleanText(body.industryServices, 200);
    const message = cleanText(body.message, 3000);

    if (!contactName || !businessName || !industryServices || message.length < 10) {
      return NextResponse.json({ error: "Please complete all required fields and provide a little more detail." }, { status: 400 });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      return NextResponse.json({ error: "Please enter a valid business email." }, { status: 400 });
    }

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) {
      return NextResponse.json({ error: "Enquiry capture is not configured. Please try again later." }, { status: 503 });
    }

    // Normalise the project URL in case a deployment variable contains the REST path.
    // supabase-js appends /rest/v1 itself, so its base URL must be the project root.
    const parsedUrl = new URL(url);
    parsedUrl.pathname = parsedUrl.pathname.replace(/(?:\\/rest\\/v1)+\\/?$/, "").replace(/\\/+$/, "");
    const supabase = createClient(parsedUrl.toString().replace(/\\/$/, ""), key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error } = await supabase.from("partner_enquiries").insert({
      email,
      contact_name: contactName,
      business_name: businessName,
      phone,
      industry_services: industryServices,
      message,
      source: "intentharbour-homepage",
      status: "new",
    });
    if (error) {
      console.error("Partner enquiry database insert failed", { code: error.code, message: error.message });
      return NextResponse.json({ error: "We couldn't save your enquiry just now. Please try again shortly." }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Partner enquiry capture failed", error);
    return NextResponse.json({ error: "We couldn't submit your enquiry. Please check the details and try again." }, { status: 500 });
  }
}
