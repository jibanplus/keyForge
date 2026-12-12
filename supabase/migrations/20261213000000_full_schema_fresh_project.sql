/*
# KeyForge — full schema for fresh Supabase project
# Run this whole file once in SQL Editor.
*/

-- ============ profiles ============
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text,
  role text NOT NULL DEFAULT 'seller',
  status text NOT NULL DEFAULT 'active',
  balance_usd numeric NOT NULL DEFAULT 0,
  bep20_address text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- helpers must exist before policies that reference them
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin');
$$;
REVOKE EXECUTE ON FUNCTION public.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, service_role;

-- auto-create seller profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, email, role, status, balance_usd)
  VALUES (NEW.id, COALESCE(NEW.email, ''), 'seller', 'active', 0)
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

DROP POLICY IF EXISTS "profiles_select_own" ON public.profiles;
CREATE POLICY "profiles_select_own" ON public.profiles
  FOR SELECT TO authenticated USING (id = auth.uid() OR public.is_admin());
DROP POLICY IF EXISTS "profiles_admin_all" ON public.profiles;
CREATE POLICY "profiles_admin_all" ON public.profiles
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
GRANT SELECT ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;

-- ============ seller_files ============
CREATE TABLE IF NOT EXISTS public.seller_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  provider_type text NOT NULL DEFAULT 'google_ai',
  credential_json jsonb,
  status text NOT NULL DEFAULT 'pending',
  active_seconds numeric NOT NULL DEFAULT 0,
  activated_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.seller_files ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "seller_files_select" ON public.seller_files;
CREATE POLICY "seller_files_select" ON public.seller_files
  FOR SELECT TO authenticated USING (seller_id = auth.uid() OR public.is_admin());
GRANT SELECT ON public.seller_files TO authenticated;
GRANT ALL ON public.seller_files TO service_role;

-- ============ gcp_connections ============
CREATE TABLE IF NOT EXISTS public.gcp_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  project_id text NOT NULL,
  setup_token text NOT NULL DEFAULT gen_random_uuid()::text,
  status text NOT NULL DEFAULT 'pending',
  connected_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (seller_id, project_id)
);
ALTER TABLE public.gcp_connections ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "gcp_connections_select" ON public.gcp_connections;
CREATE POLICY "gcp_connections_select" ON public.gcp_connections
  FOR SELECT TO authenticated USING (seller_id = auth.uid() OR public.is_admin());
GRANT SELECT ON public.gcp_connections TO authenticated;
GRANT ALL ON public.gcp_connections TO service_role;

-- ============ withdrawals ============
CREATE TABLE IF NOT EXISTS public.withdrawals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  amount_usd numeric NOT NULL,
  wallet_address text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  processed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.withdrawals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "withdrawals_select" ON public.withdrawals;
CREATE POLICY "withdrawals_select" ON public.withdrawals
  FOR SELECT TO authenticated USING (seller_id = auth.uid() OR public.is_admin());
GRANT SELECT ON public.withdrawals TO authenticated;
GRANT ALL ON public.withdrawals TO service_role;

-- ============ providers (admin-owned JSON accounts) ============
CREATE TABLE IF NOT EXISTS public.providers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  owner_name text,
  provider_type text NOT NULL DEFAULT 'google_ai',
  credential_json jsonb,
  status text NOT NULL DEFAULT 'active',
  total_spent_usd numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.providers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "providers_admin_all" ON public.providers;
CREATE POLICY "providers_admin_all" ON public.providers
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
GRANT ALL ON public.providers TO authenticated;
GRANT ALL ON public.providers TO service_role;

-- ============ packages / purchases / api_keys / topups / usage_logs ============
CREATE TABLE IF NOT EXISTS public.packages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  provider_type text NOT NULL DEFAULT 'google_ai',
  model text,
  price_usd numeric NOT NULL DEFAULT 0,
  markup_multiplier numeric NOT NULL DEFAULT 1,
  included_credit_usd numeric NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.packages ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "packages_read" ON public.packages;
CREATE POLICY "packages_read" ON public.packages FOR SELECT TO authenticated USING (active OR public.is_admin());
DROP POLICY IF EXISTS "packages_admin" ON public.packages;
CREATE POLICY "packages_admin" ON public.packages FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
GRANT SELECT ON public.packages TO authenticated;
GRANT ALL ON public.packages TO service_role;

CREATE TABLE IF NOT EXISTS public.purchases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  package_id uuid REFERENCES public.packages(id) ON DELETE SET NULL,
  price_paid_usd numeric NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'completed',
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.purchases ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "purchases_own" ON public.purchases;
CREATE POLICY "purchases_own" ON public.purchases FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin());
GRANT SELECT ON public.purchases TO authenticated;
GRANT ALL ON public.purchases TO service_role;

CREATE TABLE IF NOT EXISTS public.api_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key_hash text NOT NULL UNIQUE,
  key_preview text,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  package_id uuid REFERENCES public.packages(id) ON DELETE SET NULL,
  purchase_id uuid REFERENCES public.purchases(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'active',
  usage_limit_usd numeric NOT NULL DEFAULT 0,
  used_usd numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.api_keys ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "api_keys_own" ON public.api_keys;
CREATE POLICY "api_keys_own" ON public.api_keys FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin());
GRANT SELECT ON public.api_keys TO authenticated;
GRANT ALL ON public.api_keys TO service_role;

CREATE TABLE IF NOT EXISTS public.topups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  amount_usd numeric NOT NULL,
  method text,
  sender_number text,
  transaction_id text,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.topups ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "topups_own" ON public.topups;
CREATE POLICY "topups_own" ON public.topups FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin());
DROP POLICY IF EXISTS "topups_admin" ON public.topups;
CREATE POLICY "topups_admin" ON public.topups FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
GRANT SELECT, INSERT ON public.topups TO authenticated;
GRANT ALL ON public.topups TO service_role;

CREATE TABLE IF NOT EXISTS public.usage_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  api_key_id uuid REFERENCES public.api_keys(id) ON DELETE SET NULL,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  seller_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  provider_id uuid REFERENCES public.providers(id) ON DELETE SET NULL,
  model text,
  prompt_tokens integer,
  completion_tokens integer,
  cost_usd numeric,
  charged_usd numeric,
  status text NOT NULL DEFAULT 'success',
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.usage_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "usage_logs_select" ON public.usage_logs;
CREATE POLICY "usage_logs_select" ON public.usage_logs
  FOR SELECT TO authenticated USING (user_id = auth.uid() OR seller_id = auth.uid() OR public.is_admin());
GRANT SELECT ON public.usage_logs TO authenticated;
GRANT ALL ON public.usage_logs TO service_role;

-- ============ support_tickets ============
CREATE TABLE IF NOT EXISTS public.support_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  email text,
  category text NOT NULL DEFAULT 'general',
  subject text NOT NULL,
  message text NOT NULL,
  status text NOT NULL DEFAULT 'open',
  admin_reply text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "support_tickets_own" ON public.support_tickets;
CREATE POLICY "support_tickets_own" ON public.support_tickets
  FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
DROP POLICY IF EXISTS "support_tickets_admin" ON public.support_tickets;
CREATE POLICY "support_tickets_admin" ON public.support_tickets
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
GRANT SELECT, INSERT, UPDATE ON public.support_tickets TO authenticated;
GRANT ALL ON public.support_tickets TO service_role;

-- ============ app settings (earnings rate) ============
CREATE TABLE IF NOT EXISTS public.app_settings (
  key text PRIMARY KEY,
  value numeric NOT NULL
);
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "app_settings_admin" ON public.app_settings;
CREATE POLICY "app_settings_admin" ON public.app_settings FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
GRANT ALL ON public.app_settings TO service_role;
INSERT INTO public.app_settings (key, value) VALUES ('earnings_rate_per_100', 3) ON CONFLICT (key) DO NOTHING;

-- ============ seller RPCs ============
CREATE OR REPLACE FUNCTION public.seller_upload_file(p_name text, p_credential jsonb, p_provider_type text DEFAULT 'google_ai')
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_id uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND status = 'active') THEN
    RAISE EXCEPTION 'Account suspended';
  END IF;
  INSERT INTO public.seller_files (seller_id, name, provider_type, credential_json, status)
  VALUES (auth.uid(), p_name, p_provider_type, p_credential, 'pending')
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.seller_upload_file(text, jsonb, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.seller_upload_file(text, jsonb, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.seller_connect_project(p_project_id text, p_file_name text DEFAULT '')
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_id uuid;
BEGIN
  INSERT INTO public.gcp_connections (seller_id, project_id, setup_token, status)
  VALUES (auth.uid(), p_project_id, gen_random_uuid()::text, 'pending')
  ON CONFLICT (seller_id, project_id) DO UPDATE SET project_id = EXCLUDED.project_id
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.seller_connect_project(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.seller_connect_project(text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.seller_remove_connection(p_conn uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  DELETE FROM public.gcp_connections WHERE id = p_conn AND seller_id = auth.uid();
END;
$$;
REVOKE EXECUTE ON FUNCTION public.seller_remove_connection(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.seller_remove_connection(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.seller_request_withdrawal(p_amount numeric, p_wallet text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_id uuid;
BEGIN
  UPDATE public.profiles SET balance_usd = balance_usd - p_amount
   WHERE id = auth.uid() AND balance_usd >= p_amount;
  IF NOT FOUND THEN RAISE EXCEPTION 'Insufficient balance'; END IF;

  INSERT INTO public.withdrawals (seller_id, amount_usd, wallet_address, status)
  VALUES (auth.uid(), p_amount, p_wallet, 'pending')
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.seller_request_withdrawal(numeric, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.seller_request_withdrawal(numeric, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.seller_earnings()
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_usage numeric;
  v_rate numeric;
  v_earned numeric;
  v_next numeric;
BEGIN
  SELECT COALESCE(SUM(cost_usd), 0) INTO v_usage
    FROM public.usage_logs WHERE seller_id = auth.uid();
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

-- ============ admin RPCs ============
CREATE OR REPLACE FUNCTION public.admin_approve_file(p_file uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'not authorized'; END IF;
  UPDATE public.seller_files
     SET status = 'active', activated_at = now()
   WHERE id = p_file AND status = 'pending';
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_approve_file(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_approve_file(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_set_file_status(p_file uuid, p_status text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'not authorized'; END IF;
  UPDATE public.seller_files
     SET status = p_status,
         activated_at = CASE WHEN p_status = 'active' AND activated_at IS NULL THEN now() ELSE activated_at END
   WHERE id = p_file;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_set_file_status(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_file_status(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_set_seller_status(p_user uuid, p_status text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'not authorized'; END IF;
  UPDATE public.profiles SET status = p_status WHERE id = p_user;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_set_seller_status(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_seller_status(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_set_seller_balance(p_user uuid, p_balance numeric)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'not authorized'; END IF;
  UPDATE public.profiles SET balance_usd = p_balance WHERE id = p_user;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_set_seller_balance(uuid, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_seller_balance(uuid, numeric) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_add_seller_balance(p_user uuid, p_delta numeric)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'not authorized'; END IF;
  UPDATE public.profiles SET balance_usd = GREATEST(balance_usd + p_delta, 0) WHERE id = p_user;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_add_seller_balance(uuid, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_add_seller_balance(uuid, numeric) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_delete_user(p_user uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_role text;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'not authorized'; END IF;
  IF p_user = auth.uid() THEN RAISE EXCEPTION 'you cannot delete your own account'; END IF;
  SELECT role INTO v_role FROM public.profiles WHERE id = p_user;
  IF v_role = 'admin' THEN RAISE EXCEPTION 'admin accounts cannot be deleted'; END IF;
  DELETE FROM public.seller_files    WHERE seller_id = p_user;
  DELETE FROM public.gcp_connections WHERE seller_id = p_user;
  DELETE FROM public.withdrawals     WHERE seller_id = p_user;
  DELETE FROM public.usage_logs      WHERE seller_id = p_user OR user_id = p_user;
  DELETE FROM public.api_keys        WHERE user_id = p_user;
  DELETE FROM public.purchases       WHERE user_id = p_user;
  DELETE FROM public.topups          WHERE user_id = p_user;
  DELETE FROM public.support_tickets WHERE user_id = p_user;
  DELETE FROM public.profiles        WHERE id = p_user;
  DELETE FROM auth.users WHERE id = p_user;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_delete_user(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_delete_user(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_approve_withdrawal(p_wd uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'not authorized'; END IF;
  UPDATE public.withdrawals SET status = 'approved', processed_at = now()
   WHERE id = p_wd AND status = 'pending';
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_approve_withdrawal(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_approve_withdrawal(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_reject_withdrawal(p_wd uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_seller uuid; v_amount numeric;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'not authorized'; END IF;
  SELECT seller_id, amount_usd INTO v_seller, v_amount FROM public.withdrawals WHERE id = p_wd AND status = 'pending';
  IF v_seller IS NULL THEN RETURN; END IF;
  UPDATE public.withdrawals SET status = 'rejected', processed_at = now() WHERE id = p_wd;
  UPDATE public.profiles SET balance_usd = balance_usd + v_amount WHERE id = v_seller;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_reject_withdrawal(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_reject_withdrawal(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_earnings_rate()
RETURNS numeric LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE((SELECT value FROM public.app_settings WHERE key = 'earnings_rate_per_100'), 3);
$$;
REVOKE EXECUTE ON FUNCTION public.get_earnings_rate() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_earnings_rate() TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_set_earnings_rate(p_rate numeric)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'not authorized'; END IF;
  INSERT INTO public.app_settings (key, value) VALUES ('earnings_rate_per_100', p_rate)
  ON CONFLICT (key) DO UPDATE SET value = p_rate;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_set_earnings_rate(numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_earnings_rate(numeric) TO authenticated;

-- ============ gateway billing ============
CREATE OR REPLACE FUNCTION public.deduct_usage(p_api_key_id uuid, p_user_id uuid, p_cost_usd numeric, p_charged_usd numeric)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_ok boolean := false;
BEGIN
  UPDATE public.api_keys
     SET used_usd = used_usd + p_charged_usd
   WHERE id = p_api_key_id
     AND status = 'active'
     AND (used_usd + p_charged_usd) <= usage_limit_usd
     AND EXISTS (SELECT 1 FROM public.profiles WHERE id = p_user_id AND balance_usd >= p_cost_usd)
  RETURNING true INTO v_ok;

  IF v_ok THEN
    UPDATE public.profiles SET balance_usd = balance_usd - p_cost_usd WHERE id = p_user_id;
  END IF;
  RETURN COALESCE(v_ok, false);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.deduct_usage(uuid, uuid, numeric, numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.deduct_usage(uuid, uuid, numeric, numeric) TO service_role;
