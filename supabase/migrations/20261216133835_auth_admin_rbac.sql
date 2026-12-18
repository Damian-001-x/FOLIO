-- FOLIO Publishing Suite — Migration 0002
-- Real Authentication Profiles, Atomic First-User Super Admin,
-- System Settings, Feature Flags, AI Provider Policies, Audit Logs & Strict RLS

-- 1. User Profiles (linked 1:1 with auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL UNIQUE,
  full_name text NOT NULL DEFAULT '',
  avatar_url text,
  role text NOT NULL DEFAULT 'author'
    CHECK (role IN ('admin', 'author', 'editor', 'reviewer', 'reader')),
  is_super_admin boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'suspended', 'pending')),
  ai_daily_quota integer NOT NULL DEFAULT 100 CHECK (ai_daily_quota >= 0 AND ai_daily_quota <= 100000),
  notes text NOT NULL DEFAULT '',
  last_seen_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Singleton System Settings (Admin-controlled policies & feature flags)
CREATE TABLE IF NOT EXISTS public.system_settings (
  id integer PRIMARY KEY CHECK (id = 1),
  site_name text NOT NULL DEFAULT 'FOLIO Publishing Suite',
  allow_signups boolean NOT NULL DEFAULT true,
  require_approval boolean NOT NULL DEFAULT false,
  maintenance_mode boolean NOT NULL DEFAULT false,
  maintenance_message text NOT NULL DEFAULT 'FOLIO is undergoing scheduled maintenance. Please check back shortly.',
  announcement_enabled boolean NOT NULL DEFAULT false,
  announcement_text text NOT NULL DEFAULT '',
  announcement_tone text NOT NULL DEFAULT 'info'
    CHECK (announcement_tone IN ('info', 'warning', 'success')),
  default_signup_role text NOT NULL DEFAULT 'author'
    CHECK (default_signup_role IN ('author', 'editor', 'reviewer', 'reader')),
  default_ai_provider text NOT NULL DEFAULT 'openai',
  enabled_ai_providers jsonb NOT NULL DEFAULT '["openai","anthropic","gemini","ollama","offline_smart"]'::jsonb,
  enabled_image_models jsonb NOT NULL DEFAULT '["gpt-image-1","gpt-image-1-mini","dall-e-3","dall-e-2","gemini-nano-banana-3","gemini-3.1-flash-lite-image","gemini-3.1-flash-image","gemini-3-pro-image","prompt_only"]'::jsonb,
  feature_flags jsonb NOT NULL DEFAULT '{"ai_studio":true,"character_atelier":true,"cloud_sync":true,"exports":true,"demo_preview":true,"team_review":true}'::jsonb,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.system_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- 3. Immutable Audit Logs (Admin-readable, append-only)
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_email text,
  action text NOT NULL,
  target_type text,
  target_id text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_profiles_role_status ON public.profiles (role, status);

-- 4. SECURITY DEFINER helpers (prevent recursive RLS)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'admin'
      AND status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid()
      AND is_super_admin = true
      AND status = 'active'
  );
$$;

-- Safe boolean check for AuthGate UI (never reveals user counts or emails)
CREATE OR REPLACE FUNCTION public.has_any_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.profiles LIMIT 1);
$$;

GRANT EXECUTE ON FUNCTION public.has_any_user() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_super_admin() TO authenticated;

-- 5. Atomic first-user-becomes-Super-Admin signup trigger
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_count integer;
  v_allow_signups boolean;
  v_require_approval boolean;
  v_default_role text;
  v_jwt_role text;
  v_assigned_role text;
  v_assigned_status text;
  v_is_super boolean;
  v_full_name text;
BEGIN
  -- Serialize concurrent signups to make first-user-admin atomic
  PERFORM pg_advisory_xact_lock(741852963);

  SELECT count(*) INTO v_count FROM public.profiles;
  SELECT allow_signups, require_approval, default_signup_role
    INTO v_allow_signups, v_require_approval, v_default_role
    FROM public.system_settings
    WHERE id = 1;

  v_jwt_role := COALESCE(NULLIF(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '');

  IF v_count = 0 THEN
    v_assigned_role := 'admin';
    v_assigned_status := 'active';
    v_is_super := true;
  ELSE
    IF COALESCE(v_allow_signups, true) = false AND v_jwt_role <> 'service_role' THEN
      RAISE EXCEPTION 'Public registration is currently disabled by the administrator.';
    END IF;
    v_assigned_role := COALESCE(v_default_role, 'author');
    v_assigned_status := CASE WHEN COALESCE(v_require_approval, false) THEN 'pending' ELSE 'active' END;
    v_is_super := false;
  END IF;

  v_full_name := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'full_name'), ''),
    split_part(COALESCE(NEW.email, ''), '@', 1)
  );

  INSERT INTO public.profiles (id, email, full_name, role, is_super_admin, status)
  VALUES (NEW.id, NEW.email, v_full_name, v_assigned_role, v_is_super, v_assigned_status)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.audit_logs (actor_id, actor_email, action, target_type, target_id, details)
  VALUES (
    NEW.id,
    NEW.email,
    CASE WHEN v_is_super THEN 'system.bootstrap_super_admin' ELSE 'user.registered' END,
    'profile',
    NEW.id::text,
    jsonb_build_object('role', v_assigned_role, 'status', v_assigned_status)
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 6. Prevent non-admin privilege escalation & protect last active Super Admin
CREATE OR REPLACE FUNCTION public.prevent_profile_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_jwt_role text;
  v_other_super_admins integer;
BEGIN
  v_jwt_role := COALESCE(NULLIF(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '');
  NEW.updated_at := now();

  -- Allow trusted server service_role (still protect last active super admin)
  IF v_jwt_role = 'service_role' THEN
    IF OLD.is_super_admin = true AND OLD.status = 'active' AND (NEW.is_super_admin = false OR NEW.role <> 'admin' OR NEW.status <> 'active') THEN
      SELECT count(*) INTO v_other_super_admins
        FROM public.profiles
        WHERE is_super_admin = true AND status = 'active' AND id <> OLD.id;
      IF v_other_super_admins = 0 THEN
        RAISE EXCEPTION 'Cannot demote or suspend the last active Super Admin.';
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  -- Non-admins cannot change protected RBAC / quota / status fields
  IF NOT public.is_admin() THEN
    IF NEW.role IS DISTINCT FROM OLD.role
       OR NEW.is_super_admin IS DISTINCT FROM OLD.is_super_admin
       OR NEW.status IS DISTINCT FROM OLD.status
       OR NEW.ai_daily_quota IS DISTINCT FROM OLD.ai_daily_quota
       OR NEW.notes IS DISTINCT FROM OLD.notes
       OR NEW.email IS DISTINCT FROM OLD.email THEN
      RAISE EXCEPTION 'Forbidden: only administrators may modify roles, status, quotas, or account flags.';
    END IF;
    RETURN NEW;
  END IF;

  -- Only a Super Admin may grant or revoke is_super_admin
  IF NEW.is_super_admin IS DISTINCT FROM OLD.is_super_admin AND NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Forbidden: only a Super Admin can modify Super Admin status.';
  END IF;

  -- Never remove the last active Super Admin
  IF OLD.is_super_admin = true AND OLD.status = 'active' AND (NEW.is_super_admin = false OR NEW.role <> 'admin' OR NEW.status <> 'active') THEN
    SELECT count(*) INTO v_other_super_admins
      FROM public.profiles
      WHERE is_super_admin = true AND status = 'active' AND id <> OLD.id;
    IF v_other_super_admins = 0 THEN
      RAISE EXCEPTION 'Cannot demote or suspend the last active Super Admin.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_profile_escalation ON public.profiles;
CREATE TRIGGER trg_prevent_profile_escalation
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_profile_escalation();

-- 7. Row Level Security Policies
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Profiles policies
DROP POLICY IF EXISTS "profiles_select_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_select_own_or_admin"
  ON public.profiles FOR SELECT
  USING (auth.uid() = id OR public.is_admin());

DROP POLICY IF EXISTS "profiles_update_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_update_own_or_admin"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id OR public.is_admin())
  WITH CHECK (auth.uid() = id OR public.is_admin());

DROP POLICY IF EXISTS "profiles_delete_admin_only" ON public.profiles;
CREATE POLICY "profiles_delete_admin_only"
  ON public.profiles FOR DELETE
  USING (public.is_admin() AND auth.uid() <> id AND is_super_admin = false);

-- System settings policies (public read safe config for login gate; admin-only writes)
DROP POLICY IF EXISTS "system_settings_public_read" ON public.system_settings;
CREATE POLICY "system_settings_public_read"
  ON public.system_settings FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "system_settings_admin_update" ON public.system_settings;
CREATE POLICY "system_settings_admin_update"
  ON public.system_settings FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "system_settings_admin_insert" ON public.system_settings;
CREATE POLICY "system_settings_admin_insert"
  ON public.system_settings FOR INSERT
  WITH CHECK (public.is_admin());

-- Audit logs policies (admin read; authenticated users can append own events only)
DROP POLICY IF EXISTS "audit_logs_admin_select" ON public.audit_logs;
CREATE POLICY "audit_logs_admin_select"
  ON public.audit_logs FOR SELECT
  USING (public.is_admin());

DROP POLICY IF EXISTS "audit_logs_authenticated_insert" ON public.audit_logs;
CREATE POLICY "audit_logs_authenticated_insert"
  ON public.audit_logs FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL AND actor_id = auth.uid());

-- Explicitly grant table permissions (RLS filters rows)
GRANT SELECT ON public.system_settings TO anon, authenticated;
GRANT UPDATE, INSERT ON public.system_settings TO authenticated;
GRANT SELECT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT SELECT, INSERT ON public.audit_logs TO authenticated;
