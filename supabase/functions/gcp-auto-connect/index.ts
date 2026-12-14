import { createClient } from "npm:@supabase/supabase-js@2.57.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

const SERVICES = [
  "iam.googleapis.com",
  "cloudresourcemanager.googleapis.com",
  "serviceusage.googleapis.com",
  "aiplatform.googleapis.com",
  "generativelanguage.googleapis.com",
];

const ROLES = [
  "roles/serviceusage.serviceUsageConsumer",
  "roles/iam.serviceAccountUser",
  "roles/aiplatform.admin",
];

async function gcp(token: string, url: string, method = "GET", body?: unknown) {
  const res = await fetch(url, {
    method,
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json: any = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* non-json */ }
  return { ok: res.ok, status: res.status, json, text };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: corsHeaders });
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405, headers: corsHeaders });

  try {
    const body = await req.json().catch(() => null);
    const token = typeof body?.setup_token === "string" ? body.setup_token.trim() : "";
    const accessToken = typeof body?.access_token === "string" ? body.access_token.trim() : "";

    if (!token || !accessToken) {
      return Response.json({ error: "setup_token and access_token are required" }, { status: 400, headers: corsHeaders });
    }

    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    const { data: conn, error: cErr } = await supabase
      .from("gcp_connections")
      .select("id, seller_id, project_id, status")
      .eq("setup_token", token)
      .maybeSingle();

    if (cErr || !conn) return Response.json({ error: "Invalid setup token" }, { status: 404, headers: corsHeaders });
    if (conn.status === "connected") return Response.json({ ok: true, already: true }, { headers: corsHeaders });

    const project = conn.project_id;
    const projectId = project.replace(/-/g, "").toLowerCase();

    // 1. Ensure the project exists — create it if the caller has permission and it is missing
    const projCheck = await gcp(accessToken, `https://cloudresourcemanager.googleapis.com/v3/projects/${projectId}`);
    if (!projCheck.ok) {
      const created = await gcp(accessToken, "https://cloudresourcemanager.googleapis.com/v3/projects", "POST", {
        projectId,
        displayName: "KeyForge " + project,
      });
      if (!created.ok) {
        return Response.json({
          error: "Project not found and could not be created. Check the project ID or create it in Google Cloud Console first.",
          detail: created.text?.slice(0, 300),
        }, { status: 400, headers: corsHeaders });
      }
      // project creation is async — wait briefly for it to become usable
      await new Promise(r => setTimeout(r, 5000));
    }

    // 2. Enable required APIs
    for (const svc of SERVICES) {
      await gcp(accessToken, `https://serviceusage.googleapis.com/v1/projects/${projectId}/services/${svc}:enable`, "POST", {});
    }
    await new Promise(r => setTimeout(r, 8000));

    // 3. Create the service account
    const saId = ("kf" + Math.random().toString(36).slice(2, 10)).slice(0, 22);
    const saRes = await gcp(accessToken, `https://iam.googleapis.com/v1/projects/${projectId}/serviceAccounts`, "POST", {
      accountId: saId,
      serviceAccount: { displayName: "KeyForge Service Account" },
    });
    if (!saRes.ok) {
      return Response.json({ error: "Could not create service account", detail: saRes.text?.slice(0, 300) }, { status: 400, headers: corsHeaders });
    }
    const saEmail: string = saRes.json?.email;
    if (!saEmail) return Response.json({ error: "Service account created but email missing" }, { status: 500, headers: corsHeaders });

    // 4. Assign roles via IAM policy
    const policyRes = await gcp(accessToken, `https://cloudresourcemanager.googleapis.com/v1/projects/${projectId}:getIamPolicy`, "POST", {});
    if (policyRes.ok && policyRes.json) {
      const policy = policyRes.json;
      const bindings = Array.isArray(policy.bindings) ? policy.bindings : [];
      for (const role of ROLES) {
        let b = bindings.find((x: any) => x.role === role);
        if (!b) { b = { role, members: [] }; bindings.push(b); }
        const member = "serviceAccount:" + saEmail;
        if (!b.members.includes(member)) b.members.push(member);
      }
      policy.bindings = bindings;
      await gcp(accessToken, `https://cloudresourcemanager.googleapis.com/v1/projects/${projectId}:setIamPolicy`, "POST", { policy });
    }

    // 5. Create the JSON key
    const keyRes = await gcp(
      accessToken,
      `https://iam.googleapis.com/v1/projects/${projectId}/serviceAccounts/${encodeURIComponent(saEmail)}/keys`,
      "POST",
      { privateKeyType: "TYPE_GOOGLE_CREDENTIALS_FILE" }
    );
    if (!keyRes.ok) {
      return Response.json({
        error: "Could not create key. An organization policy may block key creation — set org policy manually or use the Cloud Shell script.",
        detail: keyRes.text?.slice(0, 300),
      }, { status: 400, headers: corsHeaders });
    }

    let cred: unknown;
    try {
      cred = JSON.parse(atob(keyRes.json.privateKeyData));
    } catch {
      return Response.json({ error: "Key data could not be decoded" }, { status: 500, headers: corsHeaders });
    }

    // 6. Store as pending seller file + mark connection connected
    const { error: fErr } = await supabase.from("seller_files").insert({
      seller_id: conn.seller_id,
      name: "gcp-" + project + "-" + new Date().toISOString().slice(0, 10),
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
  } catch (e) {
    return Response.json({ error: "Internal error", detail: String(e).slice(0, 300) }, { status: 500, headers: corsHeaders });
  }
});
