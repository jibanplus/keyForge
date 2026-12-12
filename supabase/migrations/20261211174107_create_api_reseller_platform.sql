/*
# API Reseller Platform schema (retry — tables missing)

1. New Tables
- profiles: per-user role (admin|buyer), status, balance_usd
- providers: JSON credential accounts (name, owner_name, provider_type, credential_json, status, total_spent_usd)
- packages: purchasable API packages (name, provider_type, model, price_usd, markup_multiplier, included_credit_usd, active)
- purchases: buyer package purchases (package_id, price_paid_usd)
- api_keys: hashed buyer tokens (key_hash, key_preview, user_id, package_id, purchase_id, usage_limit_usd, used_usd, status)
- usage_logs: gateway request log (api_key_id, user_id, provider_id, tokens, cost_usd, charged_usd, model, status, error_message)
- topups: manual payment requests (user_id, amount_usd, method, sender_number, transaction_id, status)

2. Functions / Triggers
- handle_new_user: on auth signup, insert a buyer profile.

3. Security
- RLS enabled on all tables with owner-scoped policies for authenticated.
- providers/packages managed by admin; packages readable by all authenticated.
- service_role granted full access for the gateway edge function.
*/