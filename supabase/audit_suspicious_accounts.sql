-- ==============================================================================
-- SUSPICIOUS ACCOUNTS AUDIT QUERY (Read-only — safe to run anytime)
-- Run in: Supabase Dashboard -> SQL Editor -> New Query -> Run
--
-- Checks:
--   1. All profiles with is_admin = true or role = 'Admin'
--   2. Any auth.users rows with suspicious raw_user_meta_data flags
--      (is_admin, isAdmin, or role = 'Admin')
--   3. All profiles with is_verified = true that lack verification metadata
--      (since the old signup trigger auto-set is_verified = true for everyone!)
-- ==============================================================================

-- 1. Admin accounts in public.profiles
SELECT
  p.id,
  p.email,
  p.name,
  p.role,
  p.is_admin,
  p.is_verified,
  p.created_at,
  p.updated_at,
  CASE
    WHEN COALESCE(u.raw_user_meta_data->>'is_admin', '') <> ''
      OR COALESCE(u.raw_user_meta_data->>'isAdmin', '') <> ''
      OR COALESCE(u.raw_user_meta_data->>'role', '') = 'Admin'
      THEN 'FLAG: Privileged flag found in signup metadata'
    ELSE 'Check manually: confirm this is an authorized owner'
  END AS audit_note
FROM public.profiles p
LEFT JOIN auth.users u ON u.id = p.id
WHERE p.is_admin = true
   OR LOWER(COALESCE(p.role, '')) = 'admin'
ORDER BY p.created_at ASC;

-- 2. Auth users with suspicious signup metadata (even if profile wasn't promoted)
SELECT
  u.id,
  u.email,
  u.raw_user_meta_data->>'is_admin' AS meta_is_admin,
  u.raw_user_meta_data->>'isAdmin' AS meta_isAdmin,
  u.raw_user_meta_data->>'role' AS meta_role,
  u.created_at,
  u.last_sign_in_at
FROM auth.users u
WHERE LOWER(COALESCE(u.raw_user_meta_data->>'is_admin', '')) IN ('true', '1', 'yes')
   OR LOWER(COALESCE(u.raw_user_meta_data->>'isAdmin', '')) IN ('true', '1', 'yes')
   OR LOWER(COALESCE(u.raw_user_meta_data->>'role', '')) = 'admin'
ORDER BY u.created_at ASC;

-- 3. Verified accounts lacking a recorded verification timestamp / review details
SELECT
  p.id,
  p.email,
  p.name,
  p.role,
  p.is_verified,
  p.profile_data->>'verifiedAt' AS verified_at,
  p.profile_data->>'verificationType' AS verification_type,
  p.profile_data->>'verificationReason' AS verification_reason,
  p.created_at
FROM public.profiles p
WHERE p.is_verified = true
ORDER BY
  CASE WHEN COALESCE(p.profile_data->>'verifiedAt', '') = '' THEN 0 ELSE 1 END,
  p.created_at ASC;
