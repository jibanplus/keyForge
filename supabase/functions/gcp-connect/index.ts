import { createClient } from "npm:@supabase/supabase-js@2.57.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: corsHeaders });
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405, headers: corsHeaders });

  try {
    const body = await req.json().catch(() => null);
    const token = typeof body?.setup_token === "string" ? body.setup_token.trim() : "";
    const keyData = typeof body?.key_json === "string"
      ? body.key_json
      : typeof body?.key_json_b64 === "string"
        ? atob(body.key_json_b64.replace(/\s/g, ""))
        : null;

    if (!token || !keyData) {
      return Response.json({ error: "setup_token and key_json are required" }, { status: 400, headers: corsHeaders });
    }

    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    const { data: conn, error: cErr } = await supabase
      .from("gcp_connections")
      .select("id, seller_id, project_id, status")
      .eq("setup_token", token)
      .maybeSingle();

    if (cErr || !conn) return Response.json({ error: "Invalid setup token" }, { status: 404, headers: corsHeaders });

    let cred: unknown;
    try { cred = JSON.parse(keyData); } catch {
      return Response.json({ error: "key_json is not valid JSON" }, { status: 400, headers: corsHeaders });
    }

    const { error: fErr } = await supabase.from("seller_files").insert({
      seller_id: conn.seller_id,
      name: "gcp-" + conn.project_id + "-" + new Date().toISOString().slice(0, 10),
      provider_type: "google_ai",
      credential_json: cred,
      status: "pending",
    });

    if (fErr) return Response.json({ error: "Could not store the key" }, { status: 500, headers: corsHeaders });

    await supabase
      .from("gcp_connections")
      .update({ status: "connected", connected_at: new Date().toISOString() })
      .eq("id", conn.id);

    return Response.json({ ok: true }, { headers: corsHeaders });
  } catch {
    return Response.json({ error: "Internal error" }, { status: 500, headers: corsHeaders });
  }
});
