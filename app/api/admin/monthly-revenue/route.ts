import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

function getUrl() {
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!raw) throw new Error("Supabase URL is not configured.");
  const url = new URL(raw);
  url.pathname = url.pathname.replace(/(?:\/rest\/v1)+\/?$/, "").replace(/\/+$/, "");
  return url.toString().replace(/\/$/, "");
}
function serviceClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("Supabase service role is not configured.");
  return createClient(getUrl(), key, { auth: { persistSession: false, autoRefreshToken: false } });
}
async function isAdmin(request: Request) {
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const allowed = (process.env.ADMIN_EMAILS || "").split(",").map(v => v.trim().toLowerCase()).filter(Boolean);
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!anon || !token || !allowed.length) return false;
  const verifier = createClient(getUrl(), anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await verifier.auth.getUser(token);
  return !error && !!data.user?.email && allowed.includes(data.user.email.toLowerCase());
}
async function generate() {
  const db = serviceClient();
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const periodStart = today.slice(0, 7) + "-01";
  const lastDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);
  const monthLabel = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(now);

  const { data: terms, error: termsError } = await db.from("supplier_commercial_terms")
    .select("supplier_id,monthly_fee,billing_start_date,billing_status")
    .eq("billing_status", "active")
    .gt("monthly_fee", 0)
    .not("billing_start_date", "is", null)
    .lte("billing_start_date", today);
  if (termsError) throw termsError;
  const eligible = terms || [];
  if (!eligible.length) return { created: 0, skipped: 0, period_start: periodStart, period_end: lastDay };

  const supplierIds = eligible.map((t: any) => t.supplier_id);
  const { data: existing, error: existingError } = await db.from("supplier_revenue_entries")
    .select("supplier_id")
    .eq("entry_type", "monthly_fee")
    .eq("period_start", periodStart)
    .in("supplier_id", supplierIds);
  if (existingError) throw existingError;
  const alreadyCharged = new Set((existing || []).map((e: any) => e.supplier_id));
  let created = 0, skipped = 0;

  for (const term of eligible as any[]) {
    if (alreadyCharged.has(term.supplier_id)) { skipped++; continue; }
    const { error } = await db.from("supplier_revenue_entries").insert({
      supplier_id: term.supplier_id,
      lead_id: null,
      entry_type: "monthly_fee",
      description: "Monthly website/territory fee for " + monthLabel,
      amount: Number(term.monthly_fee),
      currency: "GBP",
      period_start: periodStart,
      period_end: lastDay,
      entry_status: "pending"
    });
    if (error) {
      if (error.code === "23505") { skipped++; continue; }
      throw error;
    }
    created++;
  }
  return { created, skipped, period_start: periodStart, period_end: lastDay };
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== "Bearer " + secret) {
    return NextResponse.json({ error: "Unauthorised cron request." }, { status: 401 });
  }
  try {
    const result = await generate();
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    console.error("Monthly revenue cron failed", error);
    return NextResponse.json({ error: "Monthly fee generation failed." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    if (!await isAdmin(request)) return NextResponse.json({ error: "You are not authorised." }, { status: 403 });
    const result = await generate();
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    console.error("Manual monthly revenue generation failed", error);
    return NextResponse.json({ error: "Could not generate monthly fee entries." }, { status: 500 });
  }
}
