/*
  # Tighten row level security before the new backend goes live

  Every table already has RLS on. These policies and functions were too open:

  1. "Temporary nations accessible by session" (FOR ALL, anon): any visitor
     could read, edit or delete EVERY unexpired guest nation, not just their
     own (RLS cannot see which session the caller holds). Dropped; guests now
     use get_temporary_nations / delete_temporary_nation, which need the
     session id.
  2. assessment_sessions: anon could list every session id, and any signed-in
     user could edit any unlinked session. With (1) that let a user claim
     another visitor's guest nation. Both policies dropped; the table is only
     touched by the functions below.
  3. link_temporary_nation_to_user trusted a caller-supplied user id. It now
     links to auth.uid() only.
  4. "Public read access to leaderboard-visible profiles" and "Public nations
     are viewable by anyone" exposed user ids. The app reads the leaderboard
     and shared nations through SECURITY DEFINER functions, so both dropped.
  5. cleanup_expired_sessions was callable by anyone. Revoked.
  6. Older SECURITY DEFINER functions get a fixed search_path.
  7. generate_share_token called gen_random_bytes without the extensions
     schema (fails on Supabase); now URL-safe hex.
  8. Sign-up trigger failed the whole sign-up if the username was taken.
*/

-- 1. Guest nations
DROP POLICY IF EXISTS "Temporary nations accessible by session" ON saved_nations;

CREATE OR REPLACE FUNCTION get_temporary_nations(p_session_id text)
RETURNS SETOF saved_nations
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT *
  FROM saved_nations
  WHERE session_id = p_session_id
    AND length(p_session_id) >= 16
    AND is_temporary = true
    AND deleted_at IS NULL
    AND expires_at > now();
$$;

CREATE OR REPLACE FUNCTION delete_temporary_nation(p_nation_id uuid, p_session_id text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE saved_nations
  SET deleted_at = now(), updated_at = now()
  WHERE id = p_nation_id
    AND session_id = p_session_id
    AND length(p_session_id) >= 16
    AND is_temporary = true
    AND deleted_at IS NULL;
  RETURN FOUND;
END;
$$;

CREATE OR REPLACE FUNCTION create_temporary_nation(
  p_session_id text,
  p_name text,
  p_assessment_data jsonb,
  p_custom_policies jsonb DEFAULT '{}'
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  nation_id uuid;
BEGIN
  IF p_session_id IS NULL OR length(p_session_id) < 16 OR length(p_session_id) > 100 THEN
    RAISE EXCEPTION 'invalid session';
  END IF;

  INSERT INTO assessment_sessions (id)
  VALUES (p_session_id)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO saved_nations (name, session_id, assessment_data, custom_policies, is_temporary, expires_at)
  VALUES (left(p_name, 200), p_session_id, p_assessment_data, p_custom_policies, true, now() + interval '24 hours')
  RETURNING id INTO nation_id;

  RETURN nation_id;
END;
$$;

-- 2. Sessions: no direct access
DROP POLICY IF EXISTS "Sessions accessible by authenticated users" ON assessment_sessions;
DROP POLICY IF EXISTS "Sessions accessible by session id" ON assessment_sessions;

-- 3. Link guest nations to the signed-in user only
CREATE OR REPLACE FUNCTION link_temporary_nation_to_user(
  p_session_id text,
  p_user_id uuid DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- p_user_id is ignored; ownership comes from the session.
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not signed in';
  END IF;

  UPDATE saved_nations
  SET user_id = auth.uid(), is_temporary = false, expires_at = NULL,
      session_id = NULL, updated_at = now()
  WHERE session_id = p_session_id
    AND length(p_session_id) >= 16
    AND is_temporary = true
    AND expires_at > now()
    AND deleted_at IS NULL;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  UPDATE assessment_sessions
  SET user_id = auth.uid(), linked_at = now()
  WHERE id = p_session_id;

  RETURN true;
END;
$$;

-- 4. No direct public reads (functions cover the leaderboard and sharing)
DROP POLICY IF EXISTS "Public read access to leaderboard-visible profiles" ON public_profiles;
DROP POLICY IF EXISTS "Public nations are viewable by anyone" ON saved_nations;

-- 5. Cleanup is for the service role only
REVOKE EXECUTE ON FUNCTION cleanup_expired_sessions() FROM PUBLIC, anon, authenticated;

-- 6. Fixed search_path on older SECURITY DEFINER functions
ALTER FUNCTION cleanup_expired_sessions() SET search_path = public;
ALTER FUNCTION get_leaderboard_username(uuid) SET search_path = public;

-- 7. Share tokens
CREATE OR REPLACE FUNCTION generate_share_token()
RETURNS text
LANGUAGE sql
VOLATILE
SET search_path = public, extensions
AS $$
  SELECT encode(extensions.gen_random_bytes(16), 'hex');
$$;

-- 8. Sign-up never fails on a taken username
CREATE OR REPLACE FUNCTION create_public_profile()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  wanted text := COALESCE(NULLIF(left(NEW.raw_user_meta_data->>'username', 40), ''), 'User' || substr(NEW.id::text, 1, 8));
BEGIN
  IF EXISTS (SELECT 1 FROM public_profiles WHERE username = wanted) THEN
    wanted := wanted || '-' || substr(NEW.id::text, 1, 6);
  END IF;
  INSERT INTO public_profiles (user_id, username)
  VALUES (NEW.id, wanted)
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;

-- Function grants: Postgres grants EXECUTE to PUBLIC by default, so set them explicitly.
REVOKE EXECUTE ON FUNCTION get_temporary_nations(text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION delete_temporary_nation(uuid, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION link_temporary_nation_to_user(text, uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION create_public_profile() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION get_temporary_nations(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION delete_temporary_nation(uuid, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION create_temporary_nation(text, text, jsonb, jsonb) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION link_temporary_nation_to_user(text, uuid) TO authenticated;
