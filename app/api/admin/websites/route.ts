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
  const url = getUrl();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const allowed = (process.env.ADMIN_EMAILS || "").split(",").map(v => v.trim().toLowerCase()).filter(Boolean);
  if (!anonKey || !serviceKey || !allowed.length) throw new Error("Admin access is not configured");
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return { response: NextResponse.json({ error: "Please sign in." }, { status: 401 }) };
  const verifier = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await verifier.auth.getUser(token);
  if (error || !data.user?.email || !allowed.includes(data.user.email.toLowerCase())) {
    return { response: NextResponse.json({ error: "You are not authorised." }, { status: 403 }) };
  }
  const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  return { db };
}

const validStatus = (value: unknown) => ["planning", "active", "paused"].includes(String(value));

export async function GET(request: Request) {
  try {
    const access = await getAdmin(request);
    if ("response" in access) return access.response;
    const { data, error } = await access.db.from("website_projects")
      .select("id,name,industry,domain,target_locations,status,notes,created_at,updated_at")
      .order("created_at", { ascending: false });
    if (error) {
      console.error("Website projects load failed", { code: error.code, message: error.message });
      return NextResponse.json({ error: "Could not load websites. Check that the website_projects SQL setup has been run." }, { status: 500 });
    }
    return NextResponse.json({ websites: data || [] }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Website projects access failed", error);
    return NextResponse.json({ error: "Admin access is not configured." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  try {
    const access = await getAdmin(request);
    if ("response" in access) return access.response;
    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim().slice(0, 120) : "";
    const industry = typeof body.industry === "string" ? body.industry.trim().slice(0, 120) : "";
    if (!name || !industry) return NextResponse.json({ error: "Website name and industry are required." }, { status: 400 });
    const record = {
      name, industry,
      domain: typeof body.domain === "string" ? body.domain.trim().slice(0, 253) || null : null,
      target_locations: typeof body.target_locations === "string" ? body.target_locations.trim().slice(0, 1000) : "",
      status: validStatus(body.status) ? body.status : "planning",
      notes: typeof body.notes === "string" ? body.notes.trim().slice(0, 5000) : "",
    };
    const { data, error } = await access.db.from("website_projects").insert(record)
      .select("id,name,industry,domain,target_locations,status,notes,created_at,updated_at").single();
    if (error) {
      console.error("Website project create failed", { code: error.code, message: error.message });
      return NextResponse.json({ error: "Could not save website. Check the database setup." }, { status: 500 });
    }
    return NextResponse.json({ website: data }, { status: 201 });
  } catch (error) {
    console.error("Website project create failed", error);
    return NextResponse.json({ error: "Could not save website." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const access = await getAdmin(request);
    if ("response" in access) return access.response;
    const body = await request.json();
    const id = typeof body.id === "string" ? body.id : "";
    const name = typeof body.name === "string" ? body.name.trim().slice(0, 120) : "";
    const industry = typeof body.industry === "string" ? body.industry.trim().slice(0, 120) : "";
    if (!id || !name || !industry || !validStatus(body.status)) {
      return NextResponse.json({ error: "A valid website, name, industry and status are required." }, { status: 400 });
    }
    const changes = {
      name, industry,
      domain: typeof body.domain === "string" ? body.domain.trim().slice(0, 253) || null : null,
      target_locations: typeof body.target_locations === "string" ? body.target_locations.trim().slice(0, 1000) : "",
      status: body.status,
      notes: typeof body.notes === "string" ? body.notes.trim().slice(0, 5000) : "",
      updated_at: new Date().toISOString(),
    };
    const { data, error } = await access.db.from("website_projects").update(changes).eq("id", id)
      .select("id,name,industry,domain,target_locations,status,notes,created_at,updated_at").single();
    if (error) {
      console.error("Website project update failed", { code: error.code, message: error.message });
      return NextResponse.json({ error: "Could not update website." }, { status: 500 });
    }
    return NextResponse.json({ website: data });
  } catch (error) {
    console.error("Website project update failed", error);
    return NextResponse.json({ error: "Could not update website." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const access = await getAdmin(request);
    if ("response" in access) return access.response;
    const body = await request.json();
    const id = typeof body.id === "string" ? body.id : "";
    if (!id) return NextResponse.json({ error: "A website ID is required." }, { status: 400 });
    const { error } = await access.db.from("website_projects").delete().eq("id", id);
    if (error) {
      console.error("Website project delete failed", { code: error.code, message: error.message });
      return NextResponse.json({ error: "Could not delete website." }, { status: 500 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Website project delete failed", error);
    return NextResponse.json({ error: "Could not delete website." }, { status: 500 });
  }
}
