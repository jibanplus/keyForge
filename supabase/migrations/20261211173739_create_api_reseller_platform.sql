/*
# API Reseller Platform schema

1. New Tables
- profiles: extra role info for each user (id = auth user id, role: admin | buyer, status, balance)
- providers: JSON credential accounts owned by JSON providers (admin stores encrypted credential json, name, provider type, status, total_spent)
- packages: API packages a buyer can purchase (name, description, provider_type, price, markup_multiplier, active)
- purchases: links buyer to package with paid price and status
- api_keys: buyer API tokens (key_hash unique, key_preview, user_id, package_id, status, usage_limit_usd, used_usd)
- usage_logs: every gateway request (api_key_id, user_id, provider_id, prompt_tokens, completion_tokens, cost_usd, charged_usd, model, status)
- topups: balance top-up requests (user_id, amount, method, sender_number, transaction_id, status)

2. Functions / Triggers
- set_profile_role trigger: on new auth user signup, create a buyer profile automatically.
- handle_new_user matches Supabase auth default.

3. Security
- RLS enabled on all tables.
- profiles / api_keys / purchases / usage_logs / topups: owner-scoped to authenticated users (auth.uid()).
- providers: admin-only write; authenticated read of non-sensitive metadata (credential_json not selectable via column grants).
- packages: public read for active packages, admin-only write.
- Gateway requests use service_role (bypasses RLS) via edge function with explicit grants.
- Grants: authenticated CRUD on own data; service_role full access for the gateway function; anon only on profiles insert-through-signup trigger (security definer).
- No anon access to api_keys, purchases, usage_logs, topups, providers.
*/