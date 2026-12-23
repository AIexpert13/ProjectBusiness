import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

function getSupabaseUrl() {
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!raw) throw new Error("Supabase URL is not configured.");
  const url = new URL(raw);
  url.pathname = url.pathname.replace(/(?:\/rest\/v1)+\/?$/, "").replace(/\/+$/, "");
  return url.toString().replace(/\/$/, "");
}

export async function GET(request: Request) {
  try {
    const url = getSupabaseUrl();
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!anonKey || !serviceKey) {
      return NextResponse.json({ error: "Supplier portal is not configured." }, { status: 503 });
    }

    const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
    if (!token) return NextResponse.json({ error: "Please sign in." }, { status: 401 });

    const authClient = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
    const { data: authData, error: authError } = await authClient.auth.getUser(token);
    const user = authData.user;
    if (authError || !user?.email) {
      return NextResponse.json({ error: "Your session is invalid. Please sign in again." }, { status: 401 });
    }

    const db = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
    const { data: supplier, error: supplierError } = await db
      .from("suppliers")
      .select("id,company_name,contact_name,email,status")
      .ilike("email", user.email)
      .maybeSingle();

    if (supplierError) {
      console.error("Supplier lookup failed", supplierError);
      return NextResponse.json({ error: "Could not verify your supplier account." }, { status: 500 });
    }
    if (!supplier || supplier.status !== "active") {
      return NextResponse.json({ error: "Your supplier account is not active. Please contact IntentHarbour." }, { status: 403 });
    }

    const { data: leads, error: leadsError } = await db
      .from("leads")
      .select("id,customer_name,business_name,email,phone,service_required,job_description,location,postcode,message,status,created_at,website_id")
      .eq("supplier_id", supplier.id)
      .eq("consent_to_share", true)
      .order("created_at", { ascending: false });

    if (leadsError) {
      console.error("Supplier leads query failed", leadsError);
      return NextResponse.json({ error: "Could not load your assigned leads." }, { status: 500 });
    }

    return NextResponse.json({
      supplier: { company_name: supplier.company_name, contact_name: supplier.contact_name },
      leads: leads || []
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Supplier portal error", error);
    return NextResponse.json({ error: "Supplier portal is temporarily unavailable." }, { status: 503 });
  }
}
