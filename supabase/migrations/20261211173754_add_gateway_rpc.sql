/*
# Add gateway atomic deduct RPC

1. New Functions
- public.deduct_usage(p_api_key_id uuid, p_user_id uuid, p_cost_usd numeric, p_charged_usd numeric)
  Returns boolean. SECURITY DEFINER.
  Atomically: checks api_key is active, checks (used_usd + charged) <= usage_limit_usd, checks profile balance >= cost, increments used_usd and decrements balance. Returns false if any check fails.
  Designed for the gateway edge function so a concurrent burst can never overspend a key or balance.

2. Security
- REVOKE EXECUTE from PUBLIC, anon, authenticated.
- GRANT EXECUTE only to service_role.
*/
CREATE OR REPLACE FUNCTION public.deduct_usage(
  p_api_key_id uuid,
  p_user_id uuid,
  p_cost_usd numeric,
  p_charged_usd numeric
) RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ok boolean := false;
BEGIN
  UPDATE api_keys
     SET used_usd = used_usd + p_charged_usd
   WHERE id = p_api_key_id
     AND status = 'active'
     AND (used_usd + p_charged_usd) <= usage_limit_usd
     AND EXISTS (
       SELECT 1 FROM profiles
        WHERE profiles.id = p_user_id
          AND profiles.balance_usd >= p_cost_usd
     )
  RETURNING true INTO v_ok;

  IF v_ok THEN
    UPDATE profiles
       SET balance_usd = balance_usd - p_cost_usd
     WHERE id = p_user_id;
  END IF;

  RETURN COALESCE(v_ok, false);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.deduct_usage(uuid, uuid, numeric, numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.deduct_usage(uuid, uuid, numeric, numeric) TO service_role;