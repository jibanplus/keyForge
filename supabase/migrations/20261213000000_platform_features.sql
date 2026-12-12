/*
# Platform features: tutorials, announcements, notifications,
# balance transaction history, support chat, file replace/delete
*/

-- ============ tutorial playlists & videos ============
CREATE TABLE IF NOT EXISTS public.tutorial_playlists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.tutorial_playlists ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tutorial_playlists_read" ON public.tutorial_playlists;
CREATE POLICY "tutorial_playlists_read" ON public.tutorial_playlists FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "tutorial_playlists_admin" ON public.tutorial_playlists;
CREATE POLICY "tutorial_playlists_admin" ON public.tutorial_playlists FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
GRANT SELECT ON public.tutorial_playlists TO authenticated;
GRANT ALL ON public.tutorial_playlists TO service_role;

CREATE TABLE IF NOT EXISTS public.tutorial_videos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  playlist_id uuid NOT NULL REFERENCES public.tutorial_playlists(id) ON DELETE CASCADE,
  title text NOT NULL,
  video_url text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.tutorial_videos ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tutorial_videos_read" ON public.tutorial_videos;
CREATE POLICY "tutorial_videos_read" ON public.tutorial_videos FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "tutorial_videos_admin" ON public.tutorial_videos;
CREATE POLICY "tutorial_videos_admin" ON public.tutorial_videos FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
GRANT SELECT ON public.tutorial_videos TO authenticated;
GRANT ALL ON public.tutorial_videos TO service_role;

-- ============ announcements (latest updates) ============
CREATE TABLE IF NOT EXISTS public.announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "announcements_read" ON public.announcements;
CREATE POLICY "announcements_read" ON public.announcements FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "announcements_admin" ON public.announcements;
CREATE POLICY "announcements_admin" ON public.announcements FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
GRANT SELECT ON public.announcements TO authenticated;
GRANT ALL ON public.announcements TO service_role;

-- ============ notifications ============
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type text NOT NULL DEFAULT 'info',
  message text NOT NULL,
  read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "notifications_own" ON public.notifications;
CREATE POLICY "notifications_own" ON public.notifications
  FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
GRANT SELECT, UPDATE ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;

CREATE OR REPLACE FUNCTION public.notify(p_user uuid, p_type text, p_message text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.notifications (user_id, type, message) VALUES (p_user, p_type, p_message);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.notify(uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.notify(uuid, text, text) TO service_role;

-- ============ balance transaction history ============
CREATE TABLE IF NOT EXISTS public.balance_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  delta numeric NOT NULL,
  balance_after numeric NOT NULL,
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.balance_transactions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "balance_tx_own" ON public.balance_transactions;
CREATE POLICY "balance_tx_own" ON public.balance_transactions
  FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin());
GRANT SELECT ON public.balance_transactions TO authenticated;
GRANT ALL ON public.balance_transactions TO service_role;

-- ============ support chat messages ============
CREATE TABLE IF NOT EXISTS public.support_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES public.support_tickets(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL,
  is_admin boolean NOT NULL DEFAULT false,
  message text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.support_messages ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "support_messages_read" ON public.support_messages;
CREATE POLICY "support_messages_read" ON public.support_messages
  FOR SELECT TO authenticated USING (
    public.is_admin() OR EXISTS (
      SELECT 1 FROM public.support_tickets t
      WHERE t.id = ticket_id AND t.user_id = auth.uid()
    )
  );
DROP POLICY IF EXISTS "support_messages_insert" ON public.support_messages;
CREATE POLICY "support_messages_insert" ON public.support_messages
  FOR INSERT TO authenticated WITH CHECK (
    sender_id = auth.uid() AND (
      public.is_admin() OR EXISTS (
        SELECT 1 FROM public.support_tickets t
        WHERE t.id = ticket_id AND t.user_id = auth.uid()
      )
    )
  );
GRANT SELECT, INSERT ON public.support_messages TO authenticated;
GRANT ALL ON public.support_messages TO service_role;

-- when a message is added: mark ticket answered if admin, notify owner
CREATE OR REPLACE FUNCTION public.support_message_hook()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_owner uuid; v_subject text;
BEGIN
  IF NEW.is_admin THEN
    UPDATE public.support_tickets
       SET status = 'answered', admin_reply = NEW.message, updated_at = now()
     WHERE id = NEW.ticket_id;
    SELECT user_id, subject INTO v_owner, v_subject FROM public.support_tickets WHERE id = NEW.ticket_id;
    IF v_owner IS NOT NULL THEN
      PERFORM public.notify(v_owner, 'support', 'New reply on your ticket: ' || COALESCE(v_subject, ''));
    END IF;
  ELSE
    UPDATE public.support_tickets SET status = 'open', updated_at = now() WHERE id = NEW.ticket_id;
    -- notify all admins
    INSERT INTO public.notifications (user_id, type, message)
    SELECT id, 'support', 'New support message on ticket: ' || COALESCE(v_subject, '')
    FROM public.profiles WHERE role = 'admin';
    SELECT subject INTO v_subject FROM public.support_tickets WHERE id = NEW.ticket_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS support_messages_notify ON public.support_messages;
CREATE TRIGGER support_messages_notify
  AFTER INSERT ON public.support_messages
  FOR EACH ROW EXECUTE FUNCTION public.support_message_hook();

-- ============ file replace / delete ============
CREATE OR REPLACE FUNCTION public.seller_replace_file(p_file uuid, p_credential jsonb, p_name text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.seller_files
     SET credential_json = p_credential,
         name = COALESCE(p_name, name),
         status = 'pending',
         activated_at = NULL
   WHERE id = p_file AND seller_id = auth.uid();
  IF NOT FOUND THEN RAISE EXCEPTION 'File not found'; END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.seller_replace_file(uuid, jsonb, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.seller_replace_file(uuid, jsonb, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.seller_delete_file(p_file uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  DELETE FROM public.seller_files WHERE id = p_file AND seller_id = auth.uid();
END;
$$;
REVOKE EXECUTE ON FUNCTION public.seller_delete_file(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.seller_delete_file(uuid) TO authenticated;

-- ============ updated admin/seller RPCs with notify + tx history ============
CREATE OR REPLACE FUNCTION public.admin_add_seller_balance(p_user uuid, p_delta numeric)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_new numeric;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'not authorized'; END IF;
  UPDATE public.profiles SET balance_usd = GREATEST(balance_usd + p_delta, 0) WHERE id = p_user
  RETURNING balance_usd INTO v_new;
  INSERT INTO public.balance_transactions (user_id, delta, balance_after, reason)
  VALUES (p_user, p_delta, v_new, 'Admin balance adjustment');
  PERFORM public.notify(p_user, 'balance', 'Your balance was updated by admin: ' || p_delta::text || ' USD');
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_add_seller_balance(uuid, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_add_seller_balance(uuid, numeric) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_set_seller_balance(p_user uuid, p_balance numeric)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_old numeric; v_delta numeric;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'not authorized'; END IF;
  SELECT balance_usd INTO v_old FROM public.profiles WHERE id = p_user;
  UPDATE public.profiles SET balance_usd = p_balance WHERE id = p_user;
  v_delta := p_balance - COALESCE(v_old, 0);
  INSERT INTO public.balance_transactions (user_id, delta, balance_after, reason)
  VALUES (p_user, v_delta, p_balance, 'Admin balance set');
  PERFORM public.notify(p_user, 'balance', 'Your balance was set to ' || p_balance::text || ' USD by admin');
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_set_seller_balance(uuid, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_seller_balance(uuid, numeric) TO authenticated;

CREATE OR REPLACE FUNCTION public.seller_request_withdrawal(p_amount numeric, p_wallet text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_id uuid; v_new numeric;
BEGIN
  UPDATE public.profiles SET balance_usd = balance_usd - p_amount
   WHERE id = auth.uid() AND balance_usd >= p_amount
  RETURNING balance_usd INTO v_new;
  IF v_new IS NULL THEN RAISE EXCEPTION 'Insufficient balance'; END IF;

  INSERT INTO public.withdrawals (seller_id, amount_usd, wallet_address, status)
  VALUES (auth.uid(), p_amount, p_wallet, 'pending')
  RETURNING id INTO v_id;

  INSERT INTO public.balance_transactions (user_id, delta, balance_after, reason)
  VALUES (auth.uid(), -p_amount, v_new, 'Withdrawal request');
  RETURN v_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.seller_request_withdrawal(numeric, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.seller_request_withdrawal(numeric, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_approve_withdrawal(p_wd uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_seller uuid;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'not authorized'; END IF;
  UPDATE public.withdrawals SET status = 'approved', processed_at = now()
   WHERE id = p_wd AND status = 'pending'
  RETURNING seller_id INTO v_seller;
  IF v_seller IS NOT NULL THEN
    PERFORM public.notify(v_seller, 'withdrawal', 'Your withdrawal was approved. Payment is being processed.');
  END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_approve_withdrawal(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_approve_withdrawal(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_reject_withdrawal(p_wd uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_seller uuid; v_amount numeric; v_new numeric;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'not authorized'; END IF;
  SELECT seller_id, amount_usd INTO v_seller, v_amount FROM public.withdrawals WHERE id = p_wd AND status = 'pending';
  IF v_seller IS NULL THEN RETURN; END IF;
  UPDATE public.withdrawals SET status = 'rejected', processed_at = now() WHERE id = p_wd;
  UPDATE public.profiles SET balance_usd = balance_usd + v_amount WHERE id = v_seller
  RETURNING balance_usd INTO v_new;
  INSERT INTO public.balance_transactions (user_id, delta, balance_after, reason)
  VALUES (v_seller, v_amount, v_new, 'Withdrawal rejected — refund');
  PERFORM public.notify(v_seller, 'withdrawal', 'Your withdrawal was rejected. ' || v_amount::text || ' USD refunded to your balance.');
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_reject_withdrawal(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_reject_withdrawal(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_approve_file(p_file uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_seller uuid;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'not authorized'; END IF;
  UPDATE public.seller_files SET status = 'active', activated_at = now()
   WHERE id = p_file AND status = 'pending'
  RETURNING seller_id INTO v_seller;
  IF v_seller IS NOT NULL THEN
    PERFORM public.notify(v_seller, 'file', 'Your JSON file was approved and is now active.');
  END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_approve_file(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_approve_file(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_set_file_status(p_file uuid, p_status text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_seller uuid;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'not authorized'; END IF;
  UPDATE public.seller_files
     SET status = p_status,
         activated_at = CASE WHEN p_status = 'active' AND activated_at IS NULL THEN now() ELSE activated_at END
   WHERE id = p_file
  RETURNING seller_id INTO v_seller;
  IF v_seller IS NOT NULL THEN
    PERFORM public.notify(v_seller, 'file', 'File status changed to ' || p_status || '.');
  END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_set_file_status(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_file_status(uuid, text) TO authenticated;
