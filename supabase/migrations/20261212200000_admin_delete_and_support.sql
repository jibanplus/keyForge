/*
# Admin delete user + Support tickets

1. Functions
- public.is_admin(): returns true when auth.uid() belongs to an admin profile.
- public.admin_delete_user(p_user uuid): admin-only. Deletes the auth user and all
  related rows (files, connections, withdrawals, keys, usage, topups). Refuses to
  delete yourself or another admin.

2. New Tables
- support_tickets: user help requests (payment, account, general). Columns:
  user_id, email, category, subject, message, status (open|answered|closed),
  admin_reply, created_at, updated_at.

3. Security
- RLS on support_tickets: sellers see only their own tickets; admins see all.
- admin_delete_user is SECURITY DEFINER, executable by authenticated only,
  and internally verifies the caller is an admin.
*/

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
$$;

REVOKE EXECUTE ON FUNCTION public.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.admin_delete_user(p_user uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'not authorized';
  END IF;
  IF p_user = auth.uid() THEN
    RAISE EXCEPTION 'you cannot delete your own account';
  END IF;

  SELECT role INTO v_role FROM profiles WHERE id = p_user;
  IF v_role = 'admin' THEN
    RAISE EXCEPTION 'admin accounts cannot be deleted';
  END IF;

  -- remove related rows; each block tolerates missing tables/columns
  BEGIN DELETE FROM seller_files   WHERE seller_id = p_user; EXCEPTION WHEN OTHERS THEN NULL; END;
  BEGIN DELETE FROM gcp_connections WHERE seller_id = p_user; EXCEPTION WHEN OTHERS THEN NULL; END;
  BEGIN DELETE FROM withdrawals    WHERE seller_id = p_user; EXCEPTION WHEN OTHERS THEN NULL; END;
  BEGIN DELETE FROM api_keys       WHERE user_id  = p_user; EXCEPTION WHEN OTHERS THEN NULL; END;
  BEGIN DELETE FROM usage_logs     WHERE user_id  = p_user; EXCEPTION WHEN OTHERS THEN NULL; END;
  BEGIN DELETE FROM topups         WHERE user_id  = p_user; EXCEPTION WHEN OTHERS THEN NULL; END;
  BEGIN DELETE FROM purchases      WHERE user_id  = p_user; EXCEPTION WHEN OTHERS THEN NULL; END;
  BEGIN DELETE FROM support_tickets WHERE user_id = p_user; EXCEPTION WHEN OTHERS THEN NULL; END;
  BEGIN DELETE FROM profiles       WHERE id = p_user; EXCEPTION WHEN OTHERS THEN NULL; END;

  DELETE FROM auth.users WHERE id = p_user;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_delete_user(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_delete_user(uuid) TO authenticated, service_role;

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
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "support_tickets_admin" ON public.support_tickets;
CREATE POLICY "support_tickets_admin" ON public.support_tickets
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

GRANT SELECT, INSERT, UPDATE ON public.support_tickets TO authenticated;
GRANT ALL ON public.support_tickets TO service_role;
