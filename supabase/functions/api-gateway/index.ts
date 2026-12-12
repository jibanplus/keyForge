import { createClient } from "npm:@supabase/supabase-js@2.57.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    const token = authHeader.replace(/^Bearer\s+/i, "").trim();

    if (!token || !token.startsWith("sk-")) {
      return Response.json({ error: { message: "Missing or invalid API key", type: "auth_error" } }, { status: 401, headers: corsHeaders });
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body.prompt !== "string" || body.prompt.length === 0) {
      return Response.json({ error: { message: "Field 'prompt' is required", type: "invalid_request_error" } }, { status: 400, headers: corsHeaders });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const keyHash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
    const hashHex = Array.from(new Uint8Array(keyHash)).map(b => b.toString(16).padStart(2, "0")).join("");

    const { data: apiKey, error: keyError } = await supabase
      .from("api_keys")
      .select("id, user_id, status, usage_limit_usd, used_usd, package_id")
      .eq("key_hash", hashHex)
      .maybeSingle();

    if (keyError || !apiKey) {
      return Response.json({ error: { message: "Invalid API key", type: "auth_error" } }, { status: 401, headers: corsHeaders });
    }
    if (apiKey.status !== "active") {
      return Response.json({ error: { message: "API key is disabled", type: "auth_error" } }, { status: 403, headers: corsHeaders });
    }

    const { data: pkg } = await supabase
      .from("packages")
      .select("provider_type, markup_multiplier, active, model")
      .eq("id", apiKey.package_id)
      .maybeSingle();

    if (!pkg || !pkg.active) {
      return Response.json({ error: { message: "Package unavailable", type: "invalid_request_error" } }, { status: 400, headers: corsHeaders });
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("status, balance_usd")
      .eq("id", apiKey.user_id)
      .maybeSingle();

    if (!profile || profile.status !== "active") {
      return Response.json({ error: { message: "Account suspended", type: "auth_error" } }, { status: 403, headers: corsHeaders });
    }
    if (profile.balance_usd <= 0) {
      return Response.json({ error: { message: "Insufficient balance", type: "insufficient_credits" } }, { status: 402, headers: corsHeaders });
    }

    const { data: provider, error: provErr } = await supabase
      .from("seller_files")
      .select("id, seller_id, name, credential_json")
      .eq("provider_type", pkg.provider_type)
      .eq("status", "active")
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();

    if (provErr || !provider) {
      return Response.json({ error: { message: "No active provider available", type: "server_error" } }, { status: 503, headers: corsHeaders });
    }

    const isGoogle = pkg.provider_type === "google_ai";
    const credential = provider.credential_json ?? {};
    const apiKeyCred = credential.api_key ?? credential.apiKey ?? null;

    let upstream: Response;
    let upstreamUrl: string;

    if (isGoogle) {
      if (!apiKeyCred) {
        return Response.json({ error: { message: "Provider credential misconfigured", type: "server_error" } }, { status: 500, headers: corsHeaders });
      }
      const model = pkg.model || "gemini-2.0-flash";
      upstreamUrl = `https://generativelanguage.googleapis.com/v1beta/models/\${model}:generateContent?key=\${apiKeyCred}`;
      upstream = await fetch(upstreamUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: body.prompt }] }],
          generationConfig: { maxOutputTokens: body.max_tokens ?? 1024 },
        }),
      });
    } else {
      return Response.json({ error: { message: "Unsupported provider type: " + pkg.provider_type, type: "invalid_request_error" } }, { status: 400, headers: corsHeaders });
    }

    if (!upstream.ok) {
      const errText = await upstream.text();
      await supabase.from("usage_logs").insert({
        api_key_id: apiKey.id,
        user_id: apiKey.user_id,
        seller_id: provider.seller_id,
        model: pkg.model || "gemini-2.0-flash",
        status: "error",
        error_message: errText.slice(0, 500),
      });
      return Response.json({ error: { message: "Upstream provider error", type: "provider_error", detail: errText.slice(0, 200) } }, { status: 502, headers: corsHeaders });
    }

    const data = await upstream.json();
    const text = data?.candidates?.[0]?.content?.parts?.map((p: any) => p.text).join("") ?? "";
    const pt = data?.usageMetadata?.promptTokenCount ?? 0;
    const ct = data?.usageMetadata?.candidatesTokenCount ?? 0;

    const costUsd = pt * 0.0000001 + ct * 0.0000004;
    const chargedUsd = Math.max(costUsd * Number(pkg.markup_multiplier || 1), 0.0001);

    const { data: ok } = await supabase.rpc("deduct_usage", {
      p_api_key_id: apiKey.id,
      p_user_id: apiKey.user_id,
      p_cost_usd: costUsd,
      p_charged_usd: chargedUsd,
    });

    if (!ok) {
      return Response.json({ error: { message: "Usage limit or balance exceeded", type: "insufficient_credits" } }, { status: 402, headers: corsHeaders });
    }

    await supabase.from("usage_logs").insert({
      api_key_id: apiKey.id,
      user_id: apiKey.user_id,
      seller_id: provider.seller_id,
      model: pkg.model || "gemini-2.0-flash",
      prompt_tokens: pt,
      completion_tokens: ct,
      cost_usd: costUsd,
      charged_usd: chargedUsd,
      status: "success",
    });

    return Response.json(
      {
        id: crypto.randomUUID(),
        object: "completion",
        model: pkg.model || "gemini-2.0-flash",
        choices: [{ index: 0, text, finish_reason: "stop" }],
        usage: {
          prompt_tokens: pt,
          completion_tokens: ct,
          total_tokens: pt + ct,
          cost_usd: Number(chargedUsd.toFixed(6)),
        },
      },
      { headers: corsHeaders }
    );
  } catch (err: any) {
    return Response.json({ error: { message: err?.message ?? "Internal error", type: "server_error" } }, { status: 500, headers: corsHeaders });
  }
});
