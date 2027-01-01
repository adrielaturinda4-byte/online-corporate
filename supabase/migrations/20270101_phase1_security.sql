-- ==============================================================================
-- PHASE 1 SECURITY HARDENING MIGRATION (Online Corporate)
-- Safe to re-run (idempotent). Does NOT delete any existing user data.
-- Run this in: Supabase Dashboard -> SQL Editor -> New Query -> Run
--
-- What this migration does:
--   1. Adds safe helper functions: public.current_user_email() and public.is_admin()
--      (SECURITY DEFINER, fixed search_path = public, revoked from PUBLIC/anon).
--   2. Adds BEFORE INSERT/UPDATE trigger on public.profiles so clients can never
--      set or change is_admin, is_verified, or assign the 'Admin' role.
--   3. Fixes public.handle_new_user() signup trigger to ignore is_admin/isAdmin
--      from raw_user_meta_data, allow only non-admin roles, and set is_verified = false.
--   4. Drops ALL legacy policies granting writes or private reads to anon or
--      using USING (true) / WITH CHECK (true) for writes.
--   5. Enforces strict ownership-based RLS on all tables (messages, job_applications,
--      appointments, notifications, suggestions, search_history, profiles, jobs,
--      events, community_posts, announcements, checkouts).
--   6. Exposes public.public_profiles view for safe guest/directory browsing
--      WITHOUT emails, contact details, CVs, verification docs, or admin flags.
--   7. Locks down public.notifications INSERT (no direct client inserts; server/
--      service_role only).
--   8. Creates public.checkouts table matching server.ts with strict RLS.
--   9. Fixes public.get_database_storage_report() NULL-bypass bug and revokes
--      EXECUTE from PUBLIC and anon.
--  10. Adds atomic SECURITY DEFINER RPC functions for event RSVP, post likes,
--      profile ratings, skill endorsements, and profile view counts.
--  11. Configures community-media storage bucket with public SELECT and
--      owner-scoped authenticated INSERT/UPDATE/DELETE policies.
-- ==============================================================================

BEGIN;

-- ==============================================================================
-- 1. ENSURE REQUIRED TABLES EXIST (Non-destructive; keeps all existing rows)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID REFERENCES auth.users ON DELETE CASCADE,
  email TEXT PRIMARY KEY,
  name TEXT DEFAULT '',
  biz_name TEXT DEFAULT '',
  role TEXT DEFAULT 'Employee',
  occupation TEXT DEFAULT '',
  speciality TEXT DEFAULT '',
  location TEXT DEFAULT '',
  description TEXT DEFAULT '',
  photo TEXT DEFAULT '',
  logo TEXT DEFAULT '',
  is_verified BOOLEAN DEFAULT false,
  is_admin BOOLEAN DEFAULT false,
  profile_data JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS profile_data JSONB DEFAULT '{}'::jsonb;

CREATE TABLE IF NOT EXISTS public.checkouts (
  id BIGSERIAL PRIMARY KEY,
  order_id TEXT UNIQUE NOT NULL,
  user_email TEXT NOT NULL,
  user_name TEXT DEFAULT '',
  user_role TEXT DEFAULT 'Employee',
  user_business TEXT DEFAULT '',
  item_type TEXT DEFAULT 'CorporatePlan',
  item_title TEXT DEFAULT 'Corporate Subscription',
  item_description TEXT DEFAULT '',
  amount NUMERIC NOT NULL CHECK (amount >= 0),
  currency TEXT DEFAULT 'USD',
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'failed', 'cancelled', 'completed', 'refunded')),
  payment_method TEXT DEFAULT 'Credit / Debit Card',
  billing_address TEXT DEFAULT '',
  company_tax_id TEXT DEFAULT '',
  phone_number TEXT DEFAULT '',
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_checkouts_user_email ON public.checkouts(LOWER(user_email));
CREATE INDEX IF NOT EXISTS idx_checkouts_created_at ON public.checkouts(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_profiles_email_lower ON public.profiles(LOWER(email));

-- ==============================================================================
-- 2. SAFE AUTH & ADMIN HELPER FUNCTIONS (Fixed search_path, no RLS recursion)
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.current_user_email()
RETURNS text
LANGUAGE sql
STABLE
AS $$
  SELECT LOWER(COALESCE(auth.jwt() ->> 'email', ''));
$$;

REVOKE ALL ON FUNCTION public.current_user_email() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.current_user_email() TO authenticated;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.is_admin = true
      AND (
        (auth.uid() IS NOT NULL AND p.id = auth.uid())
        OR (
          COALESCE(auth.jwt() ->> 'email', '') <> ''
          AND LOWER(p.email) = LOWER(auth.jwt() ->> 'email')
        )
      )
  );
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

-- ==============================================================================
-- 3. PRIVILEGE-PROTECTION TRIGGERS (Enforced even if RLS is misconfigured)
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.protect_profile_privileged_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_privileged_ctx boolean;
  v_caller_is_admin boolean := false;
BEGIN
  v_is_privileged_ctx := (
    COALESCE(auth.role(), '') = 'service_role'
    OR COALESCE(current_setting('request.jwt.claim.role', true), '') = 'service_role'
    OR (
      session_user IN ('postgres', 'supabase_admin')
      AND COALESCE(auth.role(), '') = ''
    )
  );

  -- Allow direct SQL Editor / service_role backend maintenance
  IF v_is_privileged_ctx THEN
    RETURN NEW;
  END IF;

  -- Inside normal authenticated/anon client requests:
  IF TG_OP = 'INSERT' THEN
    -- Force safe defaults regardless of what the client sends
    NEW.is_admin := false;
    NEW.is_verified := false;
    IF NEW.role IS NULL OR NEW.role NOT IN ('Employee', 'Employer', 'BusinessOwner') THEN
      NEW.role := 'Employee';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    -- Never allow changing profile identity keys from the client
    IF NEW.email IS DISTINCT FROM OLD.email THEN
      RAISE EXCEPTION 'Profile email cannot be changed directly.';
    END IF;
    IF OLD.id IS NOT NULL AND NEW.id IS DISTINCT FROM OLD.id THEN
      RAISE EXCEPTION 'Profile ID cannot be changed directly.';
    END IF;

    -- Admins are assigned manually in the database only — NEVER from client/UI
    IF NEW.is_admin IS DISTINCT FROM OLD.is_admin THEN
      RAISE EXCEPTION 'is_admin can only be changed manually in the database.';
    END IF;

    IF NEW.role IS DISTINCT FROM OLD.role THEN
      IF NEW.role = 'Admin' OR OLD.role = 'Admin' THEN
        RAISE EXCEPTION 'The Admin role can only be managed manually in the database.';
      END IF;
      IF NEW.role NOT IN ('Employee', 'Employer', 'BusinessOwner') THEN
        RAISE EXCEPTION 'Invalid account role specified.';
      END IF;
    END IF;

    -- Only existing database admins may toggle is_verified
    IF NEW.is_verified IS DISTINCT FROM OLD.is_verified THEN
      SELECT public.is_admin() INTO v_caller_is_admin;
      IF COALESCE(v_caller_is_admin, false) IS NOT TRUE THEN
        RAISE EXCEPTION 'Only administrators can change verification status.';
      END IF;
    END IF;

    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_profile_privileged_fields ON public.profiles;
CREATE TRIGGER trg_protect_profile_privileged_fields
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_profile_privileged_fields();

-- Prevent message recipients from altering message body/participants (read receipt only)
CREATE OR REPLACE FUNCTION public.protect_message_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_privileged_ctx boolean;
BEGIN
  v_is_privileged_ctx := (
    COALESCE(auth.role(), '') = 'service_role'
    OR COALESCE(current_setting('request.jwt.claim.role', true), '') = 'service_role'
    OR (session_user IN ('postgres', 'supabase_admin') AND COALESCE(auth.role(), '') = '')
  );

  IF v_is_privileged_ctx THEN
    RETURN NEW;
  END IF;

  IF NEW.conversation_key IS DISTINCT FROM OLD.conversation_key
     OR NEW.sender_email IS DISTINCT FROM OLD.sender_email
     OR NEW.receiver_email IS DISTINCT FROM OLD.receiver_email
     OR NEW.text IS DISTINCT FROM OLD.text
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Only the read status of a message can be updated.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_message_update ON public.messages;
CREATE TRIGGER trg_protect_message_update
  BEFORE UPDATE ON public.messages
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_message_update();

-- Prevent clients from directly editing atomic counter/like/attendee arrays
CREATE OR REPLACE FUNCTION public.protect_event_attendees_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_privileged_ctx boolean;
BEGIN
  v_is_privileged_ctx := (
    COALESCE(auth.role(), '') = 'service_role'
    OR COALESCE(current_setting('request.jwt.claim.role', true), '') = 'service_role'
    OR COALESCE(current_setting('app.allow_atomic_update', true), '') = 'true'
    OR (session_user IN ('postgres', 'supabase_admin') AND COALESCE(auth.role(), '') = '')
  );
  IF NOT v_is_privileged_ctx AND NOT public.is_admin() THEN
    -- Keep existing attendees list; RSVPs must use public.toggle_event_rsvp()
    NEW.attendees := OLD.attendees;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_event_attendees_update ON public.events;
CREATE TRIGGER trg_protect_event_attendees_update
  BEFORE UPDATE ON public.events
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_event_attendees_update();

CREATE OR REPLACE FUNCTION public.protect_post_likes_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_privileged_ctx boolean;
BEGIN
  v_is_privileged_ctx := (
    COALESCE(auth.role(), '') = 'service_role'
    OR COALESCE(current_setting('request.jwt.claim.role', true), '') = 'service_role'
    OR COALESCE(current_setting('app.allow_atomic_update', true), '') = 'true'
    OR (session_user IN ('postgres', 'supabase_admin') AND COALESCE(auth.role(), '') = '')
  );
  IF NOT v_is_privileged_ctx AND NOT public.is_admin() THEN
    -- Keep existing likes list; likes must use public.toggle_post_like()
    NEW.likes := OLD.likes;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_post_likes_update ON public.community_posts;
CREATE TRIGGER trg_protect_post_likes_update
  BEFORE UPDATE ON public.community_posts
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_post_likes_update();

-- ==============================================================================
-- 4. HARDENED SIGNUP TRIGGER (Ignores is_admin/isAdmin & Admin role from metadata)
--    Does NOT run any unsafe backfill or modify existing user records.
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_requested_role TEXT;
  v_safe_role TEXT;
BEGIN
  v_requested_role := TRIM(COALESCE(NEW.raw_user_meta_data->>'role', ''));
  IF v_requested_role IN ('Employee', 'Employer', 'BusinessOwner') THEN
    v_safe_role := v_requested_role;
  ELSE
    v_safe_role := 'Employee';
  END IF;

  INSERT INTO public.profiles (
    id,
    email,
    name,
    biz_name,
    role,
    occupation,
    speciality,
    location,
    description,
    photo,
    logo,
    is_verified,
    is_admin
  )
  VALUES (
    NEW.id,
    LOWER(NEW.email),
    COALESCE(
      NEW.raw_user_meta_data->>'full_name',
      NEW.raw_user_meta_data->>'name',
      SPLIT_PART(NEW.email, '@', 1)
    ),
    COALESCE(NEW.raw_user_meta_data->>'bizName', NEW.raw_user_meta_data->>'biz_name', ''),
    v_safe_role,
    COALESCE(NEW.raw_user_meta_data->>'occupation', ''),
    COALESCE(NEW.raw_user_meta_data->>'speciality', ''),
    COALESCE(NEW.raw_user_meta_data->>'location', ''),
    COALESCE(NEW.raw_user_meta_data->>'description', ''),
    COALESCE(
      NEW.raw_user_meta_data->>'avatar_url',
      NEW.raw_user_meta_data->>'picture',
      NEW.raw_user_meta_data->>'photo',
      ''
    ),
    COALESCE(NEW.raw_user_meta_data->>'logo', ''),
    false, -- Always false until verified by server/admin
    false  -- Always false; admins are assigned manually in the database
  )
  ON CONFLICT (email) DO UPDATE
  SET
    id = COALESCE(public.profiles.id, EXCLUDED.id),
    name = CASE WHEN public.profiles.name = '' OR public.profiles.name IS NULL THEN EXCLUDED.name ELSE public.profiles.name END,
    biz_name = CASE WHEN public.profiles.biz_name = '' OR public.profiles.biz_name IS NULL THEN EXCLUDED.biz_name ELSE public.profiles.biz_name END,
    photo = CASE WHEN public.profiles.photo = '' OR public.profiles.photo IS NULL THEN EXCLUDED.photo ELSE public.profiles.photo END,
    updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ==============================================================================
-- 5. DROP ALL EXISTING RLS POLICIES ON APPLICATION TABLES (Clean slate)
--    Removes every anon policy and every USING (true) / WITH CHECK (true) write
--    policy without deleting any table data.
-- ==============================================================================
DO $$
DECLARE
  v_table text;
  v_pol record;
  v_tables text[] := ARRAY[
    'profiles',
    'messages',
    'jobs',
    'job_applications',
    'events',
    'community_posts',
    'suggestions',
    'appointments',
    'announcements',
    'notifications',
    'search_history',
    'checkouts'
  ];
BEGIN
  FOREACH v_table IN ARRAY v_tables LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = v_table
    ) THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', v_table);
      FOR v_pol IN
        SELECT policyname
        FROM pg_policies
        WHERE schemaname = 'public' AND tablename = v_table
      LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', v_pol.policyname, v_table);
      END LOOP;
    END IF;
  END LOOP;
END;
$$;

-- ==============================================================================
-- 6. STRICT OWNERSHIP-BASED RLS POLICIES
-- ==============================================================================

-- --- 6.1 public.profiles (Private table; guests use public.public_profiles view) ---
CREATE POLICY "profiles_select_own_or_admin"
ON public.profiles FOR SELECT
TO authenticated
USING (
  id = auth.uid()
  OR (public.current_user_email() <> '' AND LOWER(email) = public.current_user_email())
  OR public.is_admin()
);

CREATE POLICY "profiles_insert_own"
ON public.profiles FOR INSERT
TO authenticated
WITH CHECK (
  id = auth.uid()
  AND public.current_user_email() <> ''
  AND LOWER(email) = public.current_user_email()
  AND is_admin = false
  AND is_verified = false
  AND role IN ('Employee', 'Employer', 'BusinessOwner')
);

CREATE POLICY "profiles_update_own_or_admin"
ON public.profiles FOR UPDATE
TO authenticated
USING (
  id = auth.uid()
  OR (public.current_user_email() <> '' AND LOWER(email) = public.current_user_email())
  OR public.is_admin()
)
WITH CHECK (
  id = auth.uid()
  OR (public.current_user_email() <> '' AND LOWER(email) = public.current_user_email())
  OR public.is_admin()
);

CREATE POLICY "profiles_delete_own_or_admin"
ON public.profiles FOR DELETE
TO authenticated
USING (
  id = auth.uid()
  OR (public.current_user_email() <> '' AND LOWER(email) = public.current_user_email())
  OR public.is_admin()
);

-- --- 6.2 public.public_profiles (Safe public view — NO emails or private fields) ---
CREATE OR REPLACE VIEW public.public_profiles AS
SELECT
  p.id,
  p.name,
  p.biz_name,
  CASE
    WHEN p.role = 'Admin' THEN 'Member'
    ELSE COALESCE(p.role, 'Employee')
  END AS role,
  p.occupation,
  p.speciality,
  p.location,
  p.description,
  p.photo,
  p.logo,
  p.is_verified,
  COALESCE(p.profile_data->>'skills', '') AS skills,
  COALESCE(p.profile_data->>'business', '') AS business,
  COALESCE(p.profile_data->>'industry', '') AS industry,
  COALESCE(p.profile_data->>'website', '') AS website,
  COALESCE(p.profile_data->>'banner', '') AS banner,
  CASE
    WHEN LOWER(COALESCE(p.profile_data->>'openToWork', '')) = 'false' THEN false
    ELSE true
  END AS open_to_work,
  COALESCE(p.profile_data->'portfolio', '[]'::jsonb) AS portfolio,
  COALESCE(p.profile_data->'services', '[]'::jsonb) AS services,
  COALESCE(p.profile_data->'ratings', '[]'::jsonb) AS ratings,
  CASE
    WHEN jsonb_typeof(p.profile_data->'ratings') = 'array'
      THEN jsonb_array_length(p.profile_data->'ratings')
    ELSE 0
  END AS rating_count,
  COALESCE((
    SELECT jsonb_object_agg(
      kv.key,
      CASE WHEN jsonb_typeof(kv.value) = 'array' THEN jsonb_array_length(kv.value) ELSE 0 END
    )
    FROM jsonb_each(
      CASE
        WHEN jsonb_typeof(p.profile_data->'skillEndorsements') = 'object'
          THEN p.profile_data->'skillEndorsements'
        ELSE '{}'::jsonb
      END
    ) kv
  ), '{}'::jsonb) AS skill_endorsement_counts,
  COALESCE(p.profile_data->>'assignedPost', '') AS assigned_post,
  COALESCE(p.profile_data->>'assignedBiz', '') AS assigned_biz,
  CASE
    WHEN COALESCE(p.profile_data->>'views', '') ~ '^[0-9]+$'
      THEN (p.profile_data->>'views')::integer
    ELSE 0
  END AS views,
  p.created_at
FROM public.profiles p;

REVOKE ALL ON public.public_profiles FROM PUBLIC;
GRANT SELECT ON public.public_profiles TO anon, authenticated;

-- --- 6.3 public.messages (Participants only; admin read-only if needed for safety reports) ---
CREATE POLICY "messages_select_participants_or_admin"
ON public.messages FOR SELECT
TO authenticated
USING (
  (
    public.current_user_email() <> ''
    AND (
      LOWER(sender_email) = public.current_user_email()
      OR LOWER(receiver_email) = public.current_user_email()
    )
  )
  OR public.is_admin()
);

CREATE POLICY "messages_insert_sender_only"
ON public.messages FOR INSERT
TO authenticated
WITH CHECK (
  public.current_user_email() <> ''
  AND LOWER(sender_email) = public.current_user_email()
);

CREATE POLICY "messages_update_receiver_read_only"
ON public.messages FOR UPDATE
TO authenticated
USING (
  public.current_user_email() <> ''
  AND LOWER(receiver_email) = public.current_user_email()
)
WITH CHECK (
  public.current_user_email() <> ''
  AND LOWER(receiver_email) = public.current_user_email()
);

CREATE POLICY "messages_delete_participants_or_admin"
ON public.messages FOR DELETE
TO authenticated
USING (
  (
    public.current_user_email() <> ''
    AND (
      LOWER(sender_email) = public.current_user_email()
      OR LOWER(receiver_email) = public.current_user_email()
    )
  )
  OR public.is_admin()
);

-- --- 6.4 public.jobs (Public listings; owner-only writes) ---
CREATE POLICY "jobs_select_public"
ON public.jobs FOR SELECT
USING (true);

CREATE POLICY "jobs_insert_owner"
ON public.jobs FOR INSERT
TO authenticated
WITH CHECK (
  public.current_user_email() <> ''
  AND LOWER(poster_email) = public.current_user_email()
);

CREATE POLICY "jobs_update_owner_or_admin"
ON public.jobs FOR UPDATE
TO authenticated
USING (
  (public.current_user_email() <> '' AND LOWER(poster_email) = public.current_user_email())
  OR public.is_admin()
)
WITH CHECK (
  (public.current_user_email() <> '' AND LOWER(poster_email) = public.current_user_email())
  OR public.is_admin()
);

CREATE POLICY "jobs_delete_owner_or_admin"
ON public.jobs FOR DELETE
TO authenticated
USING (
  (public.current_user_email() <> '' AND LOWER(poster_email) = public.current_user_email())
  OR public.is_admin()
);

-- --- 6.5 public.job_applications (Candidate, employer, or admin only) ---
CREATE POLICY "job_applications_select_involved_or_admin"
ON public.job_applications FOR SELECT
TO authenticated
USING (
  (
    public.current_user_email() <> ''
    AND (
      LOWER(candidate_email) = public.current_user_email()
      OR LOWER(employer_email) = public.current_user_email()
    )
  )
  OR public.is_admin()
);

CREATE POLICY "job_applications_insert_candidate"
ON public.job_applications FOR INSERT
TO authenticated
WITH CHECK (
  public.current_user_email() <> ''
  AND LOWER(candidate_email) = public.current_user_email()
  AND status = 'Applied'
);

-- Only employer or admin may update application status (candidates cannot self-offer)
CREATE POLICY "job_applications_update_employer_or_admin"
ON public.job_applications FOR UPDATE
TO authenticated
USING (
  (public.current_user_email() <> '' AND LOWER(employer_email) = public.current_user_email())
  OR public.is_admin()
)
WITH CHECK (
  (public.current_user_email() <> '' AND LOWER(employer_email) = public.current_user_email())
  OR public.is_admin()
);

CREATE POLICY "job_applications_delete_involved_or_admin"
ON public.job_applications FOR DELETE
TO authenticated
USING (
  (
    public.current_user_email() <> ''
    AND (
      LOWER(candidate_email) = public.current_user_email()
      OR LOWER(employer_email) = public.current_user_email()
    )
  )
  OR public.is_admin()
);

-- --- 6.6 public.events (Public listings; host/admin edits; RSVP via RPC) ---
CREATE POLICY "events_select_public"
ON public.events FOR SELECT
USING (true);

CREATE POLICY "events_insert_host"
ON public.events FOR INSERT
TO authenticated
WITH CHECK (
  public.current_user_email() <> ''
  AND LOWER(host_email) = public.current_user_email()
);

CREATE POLICY "events_update_host_or_admin"
ON public.events FOR UPDATE
TO authenticated
USING (
  (public.current_user_email() <> '' AND LOWER(host_email) = public.current_user_email())
  OR public.is_admin()
)
WITH CHECK (
  (public.current_user_email() <> '' AND LOWER(host_email) = public.current_user_email())
  OR public.is_admin()
);

CREATE POLICY "events_delete_host_or_admin"
ON public.events FOR DELETE
TO authenticated
USING (
  (public.current_user_email() <> '' AND LOWER(host_email) = public.current_user_email())
  OR public.is_admin()
);

-- --- 6.7 public.community_posts (Public feed; author/admin edits; likes via RPC) ---
CREATE POLICY "community_posts_select_public"
ON public.community_posts FOR SELECT
USING (true);

CREATE POLICY "community_posts_insert_author"
ON public.community_posts FOR INSERT
TO authenticated
WITH CHECK (
  public.current_user_email() <> ''
  AND LOWER(author_email) = public.current_user_email()
);

CREATE POLICY "community_posts_update_author_or_admin"
ON public.community_posts FOR UPDATE
TO authenticated
USING (
  (public.current_user_email() <> '' AND LOWER(author_email) = public.current_user_email())
  OR public.is_admin()
)
WITH CHECK (
  (public.current_user_email() <> '' AND LOWER(author_email) = public.current_user_email())
  OR public.is_admin()
);

CREATE POLICY "community_posts_delete_author_or_admin"
ON public.community_posts FOR DELETE
TO authenticated
USING (
  (public.current_user_email() <> '' AND LOWER(author_email) = public.current_user_email())
  OR public.is_admin()
);

-- --- 6.8 public.suggestions (Sender or admin only) ---
CREATE POLICY "suggestions_select_sender_or_admin"
ON public.suggestions FOR SELECT
TO authenticated
USING (
  (public.current_user_email() <> '' AND LOWER(sender_email) = public.current_user_email())
  OR public.is_admin()
);

CREATE POLICY "suggestions_insert_sender"
ON public.suggestions FOR INSERT
TO authenticated
WITH CHECK (
  public.current_user_email() <> ''
  AND LOWER(sender_email) = public.current_user_email()
  AND status = 'Pending'
  AND COALESCE(admin_response, '') = ''
);

CREATE POLICY "suggestions_update_admin"
ON public.suggestions FOR UPDATE
TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());

CREATE POLICY "suggestions_update_sender_pending_only"
ON public.suggestions FOR UPDATE
TO authenticated
USING (
  public.current_user_email() <> ''
  AND LOWER(sender_email) = public.current_user_email()
  AND status = 'Pending'
)
WITH CHECK (
  public.current_user_email() <> ''
  AND LOWER(sender_email) = public.current_user_email()
  AND status = 'Pending'
  AND COALESCE(admin_response, '') = ''
);

CREATE POLICY "suggestions_delete_sender_or_admin"
ON public.suggestions FOR DELETE
TO authenticated
USING (
  (public.current_user_email() <> '' AND LOWER(sender_email) = public.current_user_email())
  OR public.is_admin()
);

-- --- 6.9 public.appointments (Host, booker, or admin only) ---
CREATE POLICY "appointments_select_involved_or_admin"
ON public.appointments FOR SELECT
TO authenticated
USING (
  (
    public.current_user_email() <> ''
    AND (
      LOWER(host_email) = public.current_user_email()
      OR LOWER(booker_email) = public.current_user_email()
    )
  )
  OR public.is_admin()
);

CREATE POLICY "appointments_insert_booker"
ON public.appointments FOR INSERT
TO authenticated
WITH CHECK (
  public.current_user_email() <> ''
  AND LOWER(booker_email) = public.current_user_email()
);

CREATE POLICY "appointments_update_involved_or_admin"
ON public.appointments FOR UPDATE
TO authenticated
USING (
  (
    public.current_user_email() <> ''
    AND (
      LOWER(host_email) = public.current_user_email()
      OR LOWER(booker_email) = public.current_user_email()
    )
  )
  OR public.is_admin()
)
WITH CHECK (
  (
    public.current_user_email() <> ''
    AND (
      LOWER(host_email) = public.current_user_email()
      OR LOWER(booker_email) = public.current_user_email()
    )
  )
  OR public.is_admin()
);

CREATE POLICY "appointments_delete_involved_or_admin"
ON public.appointments FOR DELETE
TO authenticated
USING (
  (
    public.current_user_email() <> ''
    AND (
      LOWER(host_email) = public.current_user_email()
      OR LOWER(booker_email) = public.current_user_email()
    )
  )
  OR public.is_admin()
);

-- --- 6.10 public.announcements (Public listings; owner/admin writes) ---
CREATE POLICY "announcements_select_public"
ON public.announcements FOR SELECT
USING (true);

CREATE POLICY "announcements_insert_owner"
ON public.announcements FOR INSERT
TO authenticated
WITH CHECK (
  public.current_user_email() <> ''
  AND LOWER(poster_email) = public.current_user_email()
);

CREATE POLICY "announcements_update_owner_or_admin"
ON public.announcements FOR UPDATE
TO authenticated
USING (
  (public.current_user_email() <> '' AND LOWER(poster_email) = public.current_user_email())
  OR public.is_admin()
)
WITH CHECK (
  (public.current_user_email() <> '' AND LOWER(poster_email) = public.current_user_email())
  OR public.is_admin()
);

CREATE POLICY "announcements_delete_owner_or_admin"
ON public.announcements FOR DELETE
TO authenticated
USING (
  (public.current_user_email() <> '' AND LOWER(poster_email) = public.current_user_email())
  OR public.is_admin()
);

-- --- 6.11 public.notifications (Owner reads/updates/deletes; NO direct client INSERT) ---
CREATE POLICY "notifications_select_owner"
ON public.notifications FOR SELECT
TO authenticated
USING (
  public.current_user_email() <> ''
  AND LOWER(user_email) = public.current_user_email()
);

-- Note: No INSERT policy for anon or authenticated!
-- Notifications must be created exclusively through a controlled server path (service_role).

CREATE POLICY "notifications_update_owner"
ON public.notifications FOR UPDATE
TO authenticated
USING (
  public.current_user_email() <> ''
  AND LOWER(user_email) = public.current_user_email()
)
WITH CHECK (
  public.current_user_email() <> ''
  AND LOWER(user_email) = public.current_user_email()
);

CREATE POLICY "notifications_delete_owner"
ON public.notifications FOR DELETE
TO authenticated
USING (
  public.current_user_email() <> ''
  AND LOWER(user_email) = public.current_user_email()
);

-- --- 6.12 public.search_history (Owner only) ---
CREATE POLICY "search_history_all_owner"
ON public.search_history FOR ALL
TO authenticated
USING (
  public.current_user_email() <> ''
  AND LOWER(user_email) = public.current_user_email()
)
WITH CHECK (
  public.current_user_email() <> ''
  AND LOWER(user_email) = public.current_user_email()
);

-- --- 6.13 public.checkouts (Owner sees own; client can only insert pending; server completes) ---
CREATE POLICY "checkouts_select_owner_or_admin"
ON public.checkouts FOR SELECT
TO authenticated
USING (
  (public.current_user_email() <> '' AND LOWER(user_email) = public.current_user_email())
  OR public.is_admin()
);

CREATE POLICY "checkouts_insert_owner_pending_only"
ON public.checkouts FOR INSERT
TO authenticated
WITH CHECK (
  public.current_user_email() <> ''
  AND LOWER(user_email) = public.current_user_email()
  AND status = 'pending'
);

-- No client UPDATE or DELETE on checkouts; status transitions happen server-side (service_role).

-- ==============================================================================
-- 7. FIX ADMIN STORAGE REPORT RPC (Rejects NULL/missing profile & revokes anon)
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.get_database_storage_report()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email TEXT := public.current_user_email();
  v_is_admin BOOLEAN := false;
  v_result jsonb;
BEGIN
  IF v_email = '' THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT p.is_admin INTO v_is_admin
  FROM public.profiles p
  WHERE (
    (auth.uid() IS NOT NULL AND p.id = auth.uid())
    OR LOWER(p.email) = v_email
  )
  ORDER BY (p.is_admin = true) DESC
  LIMIT 1;

  -- Rejects missing profile rows (NULL) as well as non-admin users (false)
  IF COALESCE(v_is_admin, false) IS NOT TRUE THEN
    RAISE EXCEPTION 'Administrator privileges required';
  END IF;

  SELECT jsonb_build_object(
    'database_bytes', pg_database_size(current_database()),
    'tables', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'table_name', relname,
          'row_count', GREATEST(n_live_tup, 0),
          'total_bytes', pg_total_relation_size(relid)
        )
        ORDER BY pg_total_relation_size(relid) DESC
      )
      FROM pg_stat_user_tables
      WHERE schemaname = 'public'
    ), '[]'::jsonb)
  ) INTO v_result;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.get_database_storage_report() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_database_storage_report() TO authenticated;

-- ==============================================================================
-- 8. ATOMIC SECURITY DEFINER RPC FUNCTIONS
--    (RSVP, post likes, ratings, skill endorsements, and profile view counts)
-- ==============================================================================

-- 8.1 Event RSVP toggle (changes ONLY the caller's entry in events.attendees)
CREATE OR REPLACE FUNCTION public.toggle_event_rsvp(p_event_id TEXT)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email TEXT := public.current_user_email();
  v_attendees jsonb;
  v_updated jsonb;
  v_joined boolean;
BEGIN
  IF v_email = '' THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT COALESCE(attendees, '[]'::jsonb)
  INTO v_attendees
  FROM public.events
  WHERE id = p_event_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Event not found';
  END IF;

  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements_text(v_attendees) elem
    WHERE LOWER(elem) = v_email
  ) THEN
    SELECT COALESCE(jsonb_agg(elem), '[]'::jsonb)
    INTO v_updated
    FROM jsonb_array_elements_text(v_attendees) elem
    WHERE LOWER(elem) <> v_email;
    v_joined := false;
  ELSE
    v_updated := v_attendees || to_jsonb(v_email);
    v_joined := true;
  END IF;

  PERFORM set_config('app.allow_atomic_update', 'true', true);
  UPDATE public.events
  SET attendees = v_updated
  WHERE id = p_event_id;
  PERFORM set_config('app.allow_atomic_update', 'false', true);

  RETURN jsonb_build_object(
    'event_id', p_event_id,
    'joined', v_joined,
    'attendee_count', jsonb_array_length(v_updated)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.toggle_event_rsvp(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.toggle_event_rsvp(TEXT) TO authenticated;

-- 8.2 Community post like toggle (changes ONLY the caller's entry in likes)
CREATE OR REPLACE FUNCTION public.toggle_post_like(p_post_id TEXT)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email TEXT := public.current_user_email();
  v_likes jsonb;
  v_updated jsonb;
  v_liked boolean;
BEGIN
  IF v_email = '' THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT COALESCE(likes, '[]'::jsonb)
  INTO v_likes
  FROM public.community_posts
  WHERE id = p_post_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Post not found';
  END IF;

  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements_text(v_likes) elem
    WHERE LOWER(elem) = v_email
  ) THEN
    SELECT COALESCE(jsonb_agg(elem), '[]'::jsonb)
    INTO v_updated
    FROM jsonb_array_elements_text(v_likes) elem
    WHERE LOWER(elem) <> v_email;
    v_liked := false;
  ELSE
    v_updated := v_likes || to_jsonb(v_email);
    v_liked := true;
  END IF;

  PERFORM set_config('app.allow_atomic_update', 'true', true);
  UPDATE public.community_posts
  SET likes = v_updated
  WHERE id = p_post_id;
  PERFORM set_config('app.allow_atomic_update', 'false', true);

  RETURN jsonb_build_object(
    'post_id', p_post_id,
    'liked', v_liked,
    'like_count', jsonb_array_length(v_updated)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.toggle_post_like(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.toggle_post_like(TEXT) TO authenticated;

-- 8.3 Atomic profile rating (1..5, no self-rating, one vote per caller)
CREATE OR REPLACE FUNCTION public.rate_profile(p_target_id UUID, p_rating INTEGER)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email TEXT := public.current_user_email();
  v_target_email TEXT;
  v_data jsonb;
  v_voters jsonb;
  v_ratings jsonb;
BEGIN
  IF v_email = '' THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_rating IS NULL OR p_rating < 1 OR p_rating > 5 THEN
    RAISE EXCEPTION 'Rating must be between 1 and 5';
  END IF;

  SELECT LOWER(email), COALESCE(profile_data, '{}'::jsonb)
  INTO v_target_email, v_data
  FROM public.profiles
  WHERE id = p_target_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Target profile not found';
  END IF;

  IF v_target_email = v_email OR p_target_id = auth.uid() THEN
    RAISE EXCEPTION 'You cannot rate your own profile';
  END IF;

  v_voters := CASE
    WHEN jsonb_typeof(v_data->'ratingVoters') = 'object' THEN v_data->'ratingVoters'
    ELSE '{}'::jsonb
  END;
  v_voters := jsonb_set(v_voters, ARRAY[v_email], to_jsonb(p_rating), true);

  SELECT COALESCE(jsonb_agg((value)::integer), '[]'::jsonb)
  INTO v_ratings
  FROM jsonb_each_text(v_voters)
  WHERE value ~ '^[1-5]$';

  v_data := jsonb_set(v_data, ARRAY['ratingVoters'], v_voters, true);
  v_data := jsonb_set(v_data, ARRAY['ratings'], v_ratings, true);

  UPDATE public.profiles
  SET profile_data = v_data,
      updated_at = now()
  WHERE id = p_target_id;

  RETURN jsonb_build_object(
    'target_id', p_target_id,
    'rating', p_rating,
    'ratings', v_ratings,
    'rating_count', jsonb_array_length(v_ratings)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rate_profile(UUID, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rate_profile(UUID, INTEGER) TO authenticated;

-- 8.4 Atomic skill endorsement toggle (no self-endorsement)
CREATE OR REPLACE FUNCTION public.toggle_skill_endorsement(p_target_id UUID, p_skill TEXT)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email TEXT := public.current_user_email();
  v_target_email TEXT;
  v_clean_skill TEXT := TRIM(COALESCE(p_skill, ''));
  v_data jsonb;
  v_all_endorsements jsonb;
  v_skill_list jsonb;
  v_updated_list jsonb;
  v_endorsed boolean;
BEGIN
  IF v_email = '' THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF v_clean_skill = '' OR LENGTH(v_clean_skill) > 100 THEN
    RAISE EXCEPTION 'Invalid skill name';
  END IF;

  SELECT LOWER(email), COALESCE(profile_data, '{}'::jsonb)
  INTO v_target_email, v_data
  FROM public.profiles
  WHERE id = p_target_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Target profile not found';
  END IF;

  IF v_target_email = v_email OR p_target_id = auth.uid() THEN
    RAISE EXCEPTION 'You cannot endorse your own skills';
  END IF;

  v_all_endorsements := CASE
    WHEN jsonb_typeof(v_data->'skillEndorsements') = 'object'
      THEN v_data->'skillEndorsements'
    ELSE '{}'::jsonb
  END;

  v_skill_list := CASE
    WHEN jsonb_typeof(v_all_endorsements->v_clean_skill) = 'array'
      THEN v_all_endorsements->v_clean_skill
    ELSE '[]'::jsonb
  END;

  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements_text(v_skill_list) elem
    WHERE LOWER(elem) = v_email
  ) THEN
    SELECT COALESCE(jsonb_agg(elem), '[]'::jsonb)
    INTO v_updated_list
    FROM jsonb_array_elements_text(v_skill_list) elem
    WHERE LOWER(elem) <> v_email;
    v_endorsed := false;
  ELSE
    v_updated_list := v_skill_list || to_jsonb(v_email);
    v_endorsed := true;
  END IF;

  v_all_endorsements := jsonb_set(v_all_endorsements, ARRAY[v_clean_skill], v_updated_list, true);
  v_data := jsonb_set(v_data, ARRAY['skillEndorsements'], v_all_endorsements, true);

  UPDATE public.profiles
  SET profile_data = v_data,
      updated_at = now()
  WHERE id = p_target_id;

  RETURN jsonb_build_object(
    'target_id', p_target_id,
    'skill', v_clean_skill,
    'endorsed', v_endorsed,
    'count', jsonb_array_length(v_updated_list)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.toggle_skill_endorsement(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.toggle_skill_endorsement(UUID, TEXT) TO authenticated;

-- 8.5 Atomic profile view counter (ignores self-views)
CREATE OR REPLACE FUNCTION public.increment_profile_view(p_target_id UUID)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email TEXT := public.current_user_email();
  v_target_email TEXT;
  v_data jsonb;
  v_current_views integer := 0;
BEGIN
  IF v_email = '' THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT LOWER(email), COALESCE(profile_data, '{}'::jsonb)
  INTO v_target_email, v_data
  FROM public.profiles
  WHERE id = p_target_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Target profile not found';
  END IF;

  IF COALESCE(v_data->>'views', '') ~ '^[0-9]+$' THEN
    v_current_views := (v_data->>'views')::integer;
  END IF;

  IF v_target_email = v_email OR p_target_id = auth.uid() THEN
    RETURN jsonb_build_object(
      'target_id', p_target_id,
      'incremented', false,
      'views', v_current_views
    );
  END IF;

  v_current_views := v_current_views + 1;
  v_data := jsonb_set(v_data, ARRAY['views'], to_jsonb(v_current_views), true);

  UPDATE public.profiles
  SET profile_data = v_data
  WHERE id = p_target_id;

  RETURN jsonb_build_object(
    'target_id', p_target_id,
    'incremented', true,
    'views', v_current_views
  );
END;
$$;

REVOKE ALL ON FUNCTION public.increment_profile_view(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.increment_profile_view(UUID) TO authenticated;

-- ==============================================================================
-- 9. STORAGE BUCKET & RLS POLICIES FOR community-media
--    Public read; authenticated writes strictly scoped to <auth.uid()>/...
-- ==============================================================================
DO $$
DECLARE
  v_pol record;
BEGIN
  INSERT INTO storage.buckets (id, name, public)
  VALUES ('community-media', 'community-media', true)
  ON CONFLICT (id) DO UPDATE SET public = true;

  -- Drop any pre-existing permissive policies targeting community-media
  FOR v_pol IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND (
        policyname ILIKE '%community%'
        OR COALESCE(qual, '') ILIKE '%community-media%'
        OR COALESCE(with_check, '') ILIKE '%community-media%'
      )
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON storage.objects;', v_pol.policyname);
  END LOOP;

  -- Public SELECT so posted photos/videos render for guests and members
  CREATE POLICY "community_media_public_read"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'community-media');

  -- Authenticated INSERT only inside the caller's own UID folder
  CREATE POLICY "community_media_auth_insert_own_folder"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'community-media'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

  -- Authenticated UPDATE only for objects owned by the caller (or admin)
  CREATE POLICY "community_media_owner_update"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'community-media'
    AND (
      owner = auth.uid()
      OR (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin()
    )
  )
  WITH CHECK (
    bucket_id = 'community-media'
    AND (
      owner = auth.uid()
      OR (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin()
    )
  );

  -- Authenticated DELETE only for objects owned by the caller (or admin)
  CREATE POLICY "community_media_owner_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'community-media'
    AND (
      owner = auth.uid()
      OR (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin()
    )
  );
EXCEPTION WHEN insufficient_privilege THEN
  RAISE NOTICE 'Skipped storage.objects policy changes due to insufficient privilege. Apply community-media policies in Supabase Dashboard -> Storage.';
END;
$$;

COMMIT;
