/*
# Per-file manual usage + admin adjust

1. seller_files.usage_usd: admin-adjustable usage counter shown next to
   the active-time counter. Counted toward seller earnings.
2. admin_adjust_file_usage(p_file, p_delta): admin-only +/- usage adjust.
3. seller_earnings: usage now = gateway usage_logs + manual file usage.
*/

ALTER TABLE public.seller_files
  ADD COLUMN IF NOT EXISTS usage_usd numeric NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION public.admin_adjust_file_usage(p_file uuid, p_delta numeric)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'not authorized'; END IF;
  UPDATE public.seller_files
     SET usage_usd = GREATEST(usage_usd + p_delta, 0)
   WHERE id = p_file;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_adjust_file_usage(uuid, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_adjust_file_usage(uuid, numeric) TO authenticated;

CREATE OR REPLACE FUNCTION public.seller_earnings()
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_usage numeric;
  v_rate numeric;
  v_earned numeric;
  v_next numeric;
BEGIN
  SELECT COALESCE((SELECT SUM(cost_usd) FROM public.usage_logs WHERE seller_id = auth.uid()), 0)
       + COALESCE((SELECT SUM(usage_usd) FROM public.seller_files WHERE seller_id = auth.uid()), 0)
    INTO v_usage;
  SELECT COALESCE(value, 3) INTO v_rate FROM public.app_settings WHERE key = 'earnings_rate_per_100';
  v_earned := CASE WHEN v_usage >= 100 THEN v_usage * v_rate / 100 ELSE 0 END;
  v_next := (floor(v_usage / 100) + 1) * 100;
  RETURN json_build_object(
    'usage_usd', v_usage,
    'rate_per_100', v_rate,
    'earnings_usd', v_earned,
    'next_milestone_at', v_next
  );
END;
$$;
REVOKE EXECUTE ON FUNCTION public.seller_earnings() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.seller_earnings() TO authenticated;
