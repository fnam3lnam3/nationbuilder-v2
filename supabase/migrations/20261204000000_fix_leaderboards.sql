/*
  # Fix leaderboards and close sharing holes

  Why the leaderboards were empty even while the database was up:
    1. The app read other users' nations straight from saved_nations, but row
       level security only lets a user read their OWN rows (or is_public rows).
       Every other user's nation was filtered out, so the boards stayed empty.
    2. "Show on leaderboard" was stored on public_profiles (one flag per
       account) while the UI toggled it per nation, so toggling one nation
       published or hid every nation the account owned.

  Fix:
    - saved_nations.on_leaderboard: per-nation opt-in.
    - get_leaderboard_nations(): SECURITY DEFINER reader that returns only
      opted-in, non-deleted, non-temporary nations and only the columns the
      board needs (no user ids or emails).
    - get_leaderboard_nation(): same, for one nation (the "view" modal).
    - set_nation_leaderboard_visibility(): owner-only setter (uses auth.uid()).

  Security fixes in the same area:
    - "Shared nations accessible by token" let anyone read EVERY nation that
      had a share token, without knowing the token (RLS cannot see the token
      the caller holds). Dropped; get_shared_nation(token) replaces it.
    - make_nation_public / make_nation_private trusted a caller-supplied
      user_id, so anyone could publish someone else's nation by passing that
      user's id. They now use auth.uid() and ignore the argument.
*/

ALTER TABLE saved_nations
  ADD COLUMN IF NOT EXISTS on_leaderboard boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_saved_nations_on_leaderboard
  ON saved_nations (updated_at DESC)
  WHERE on_leaderboard = true AND deleted_at IS NULL AND is_temporary = false;

-- Carry over nations whose owner had the old account-wide flag switched on.
UPDATE saved_nations sn
SET on_leaderboard = true
FROM public_profiles pp
WHERE pp.user_id = sn.user_id
  AND pp.is_leaderboard_visible = true
  AND sn.deleted_at IS NULL
  AND sn.is_temporary = false;

CREATE OR REPLACE FUNCTION get_leaderboard_nations(p_limit integer DEFAULT 200)
RETURNS TABLE (
  id uuid,
  name text,
  username text,
  assessment_data jsonb,
  custom_policies jsonb,
  created_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    sn.id,
    sn.name,
    COALESCE(pp.display_name, pp.username, 'Anonymous') AS username,
    sn.assessment_data,
    sn.custom_policies,
    sn.created_at
  FROM saved_nations sn
  LEFT JOIN public_profiles pp ON pp.user_id = sn.user_id
  WHERE sn.on_leaderboard = true
    AND sn.deleted_at IS NULL
    AND sn.is_temporary = false
  ORDER BY sn.updated_at DESC
  LIMIT LEAST(GREATEST(p_limit, 1), 1000);
$$;

CREATE OR REPLACE FUNCTION get_leaderboard_nation(p_nation_id uuid)
RETURNS TABLE (
  id uuid,
  name text,
  username text,
  assessment_data jsonb,
  custom_policies jsonb,
  created_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    sn.id,
    sn.name,
    COALESCE(pp.display_name, pp.username, 'Anonymous') AS username,
    sn.assessment_data,
    sn.custom_policies,
    sn.created_at
  FROM saved_nations sn
  LEFT JOIN public_profiles pp ON pp.user_id = sn.user_id
  WHERE sn.id = p_nation_id
    AND sn.on_leaderboard = true
    AND sn.deleted_at IS NULL
    AND sn.is_temporary = false;
$$;

CREATE OR REPLACE FUNCTION set_nation_leaderboard_visibility(p_nation_id uuid, p_visible boolean)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not signed in';
  END IF;

  -- Make sure the owner has a profile so the board can show a name.
  INSERT INTO public_profiles (user_id, username)
  SELECT auth.uid(), 'User' || substr(auth.uid()::text, 1, 8)
  WHERE NOT EXISTS (SELECT 1 FROM public_profiles WHERE user_id = auth.uid());

  UPDATE saved_nations
  SET on_leaderboard = p_visible, updated_at = now()
  WHERE id = p_nation_id
    AND user_id = auth.uid()
    AND deleted_at IS NULL;

  RETURN FOUND;
END;
$$;

-- Kept for older clients: now toggles the single nation, not the account.
CREATE OR REPLACE FUNCTION toggle_leaderboard_visibility(p_nation_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  current_value boolean;
BEGIN
  SELECT on_leaderboard INTO current_value
  FROM saved_nations
  WHERE id = p_nation_id AND user_id = auth.uid() AND deleted_at IS NULL;

  IF current_value IS NULL THEN
    RETURN false;
  END IF;

  PERFORM set_nation_leaderboard_visibility(p_nation_id, NOT current_value);
  RETURN NOT current_value;
END;
$$;

-- Sharing: read one nation by its token instead of exposing all shared rows.
DROP POLICY IF EXISTS "Shared nations accessible by token" ON saved_nations;

CREATE OR REPLACE FUNCTION get_shared_nation(p_share_token text)
RETURNS TABLE (id uuid, name text, assessment_data jsonb, custom_policies jsonb, created_at timestamptz)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id, name, assessment_data, custom_policies, created_at
  FROM saved_nations
  WHERE share_token = p_share_token
    AND p_share_token IS NOT NULL
    AND length(p_share_token) >= 16
    AND deleted_at IS NULL;
$$;

CREATE OR REPLACE FUNCTION make_nation_public(nation_id uuid, user_id uuid DEFAULT NULL)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  token text;
BEGIN
  -- user_id argument is ignored; ownership comes from the session.
  SELECT share_token INTO token
  FROM saved_nations sn
  WHERE sn.id = make_nation_public.nation_id AND sn.user_id = auth.uid();

  IF token IS NULL THEN
    token := generate_share_token();
  END IF;

  UPDATE saved_nations sn
  SET is_public = true, share_token = token, updated_at = now()
  WHERE sn.id = make_nation_public.nation_id AND sn.user_id = auth.uid();

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  RETURN token;
END;
$$;

CREATE OR REPLACE FUNCTION make_nation_private(nation_id uuid, user_id uuid DEFAULT NULL)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE saved_nations sn
  SET is_public = false, share_token = NULL, updated_at = now()
  WHERE sn.id = make_nation_private.nation_id AND sn.user_id = auth.uid();
  RETURN FOUND;
END;
$$;

GRANT EXECUTE ON FUNCTION get_leaderboard_nations(integer) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION get_leaderboard_nation(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION get_shared_nation(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION set_nation_leaderboard_visibility(uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION toggle_leaderboard_visibility(uuid) TO authenticated;
REVOKE EXECUTE ON FUNCTION set_nation_leaderboard_visibility(uuid, boolean) FROM anon;
