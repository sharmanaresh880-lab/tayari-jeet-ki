-- Tayari Jeet Ki: roles (student / staff / one admin), staff approval, admin access, AI assistant usage.
-- Run once in Supabase Dashboard -> SQL Editor, AFTER supabase/setup.sql. Safe to run on existing data.

-- ===== 1. Roles and account status on profiles =====
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'staff', 'admin')),
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'pending', 'rejected')),
  ADD COLUMN IF NOT EXISTS email text NOT NULL DEFAULT '' CHECK (length(email) <= 320),
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

-- There can only ever be one admin.
CREATE UNIQUE INDEX IF NOT EXISTS profiles_single_admin_idx ON public.profiles ((role)) WHERE role = 'admin';

UPDATE public.profiles p SET email = coalesce(u.email, '') FROM auth.users u WHERE u.id = p.id AND p.email = '';

-- Students and staff may edit only their name and ID. Role, status and email are changed by the admin
-- (through admin_set_member_status) or in the SQL editor, never by the account itself.
REVOKE INSERT, UPDATE ON public.profiles FROM authenticated;
GRANT UPDATE (display_name, student_id, updated_at) ON public.profiles TO authenticated;
DROP POLICY IF EXISTS "Insert own profile" ON public.profiles;

-- New accounts: staff requests (created by the server with app_metadata.signup_role = 'staff') start
-- as pending; everyone else is a student. app_metadata cannot be set by the person signing up.
CREATE OR REPLACE FUNCTION public.create_student_profile() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  is_staff boolean := coalesce(NEW.raw_app_meta_data ->> 'signup_role', '') = 'staff';
BEGIN
  INSERT INTO public.profiles (id, email, display_name, role, status)
  VALUES (
    NEW.id,
    coalesce(NEW.email, ''),
    left(coalesce(NEW.raw_user_meta_data ->> 'display_name', ''), 100),
    CASE WHEN is_staff THEN 'staff' ELSE 'student' END,
    CASE WHEN is_staff THEN 'pending' ELSE 'active' END
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.create_student_profile() FROM public, anon, authenticated;

-- ===== 2. Helper checks (SECURITY DEFINER so policies can call them without recursion) =====
CREATE OR REPLACE FUNCTION public.is_admin() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin' AND status = 'active');
$$;
CREATE OR REPLACE FUNCTION public.is_active_member() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND status = 'active');
$$;
REVOKE EXECUTE ON FUNCTION public.is_admin(), public.is_active_member() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_admin(), public.is_active_member() TO authenticated;

-- ===== 3. The admin can see every student's and staff member's records =====
DROP POLICY IF EXISTS "Admin reads all profiles" ON public.profiles;
CREATE POLICY "Admin reads all profiles" ON public.profiles FOR SELECT TO authenticated USING (public.is_admin());
DROP POLICY IF EXISTS "Admin reads all materials" ON public.student_materials;
CREATE POLICY "Admin reads all materials" ON public.student_materials FOR SELECT TO authenticated USING (public.is_admin());
DROP POLICY IF EXISTS "Admin reads all quiz attempts" ON public.quiz_attempts;
CREATE POLICY "Admin reads all quiz attempts" ON public.quiz_attempts FOR SELECT TO authenticated USING (public.is_admin());
DROP POLICY IF EXISTS "Admin reads all question sets" ON public.manual_question_sets;
CREATE POLICY "Admin reads all question sets" ON public.manual_question_sets FOR SELECT TO authenticated USING (public.is_admin());

-- ===== 4. Pending or rejected accounts cannot save anything =====
ALTER POLICY "Insert own materials" ON public.student_materials
  WITH CHECK (user_id = (SELECT auth.uid()) AND public.is_active_member());
ALTER POLICY "Update own materials" ON public.student_materials
  USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()) AND public.is_active_member());
ALTER POLICY "Insert own question sets" ON public.manual_question_sets
  WITH CHECK (user_id = (SELECT auth.uid()) AND public.is_active_member());
ALTER POLICY "Insert own quiz attempts" ON public.quiz_attempts WITH CHECK (
  user_id = (SELECT auth.uid()) AND public.is_active_member() AND (
    (total = 3 AND ((topic = 'Industrial training fundamentals' AND score = public.student_quiz_score(answers))
                 OR (topic = 'Industrial robots, cobots and autonomous robots' AND score = public.robotics_quiz_score(answers))))
    OR (total = 4 AND topic = 'Industrial Robots, Cobots, AMR and Welding Robots' AND score = public.four_robotics_quiz_score(answers))
  )
);

-- ===== 5. Admin actions: approve / reject / deactivate accounts =====
CREATE OR REPLACE FUNCTION public.admin_set_member_status(target uuid, new_status text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only the admin can change account status' USING ERRCODE = '42501';
  END IF;
  IF new_status NOT IN ('active', 'pending', 'rejected') THEN
    RAISE EXCEPTION 'Invalid status %', new_status USING ERRCODE = '22023';
  END IF;
  IF target = auth.uid() THEN
    RAISE EXCEPTION 'The admin account cannot change its own status' USING ERRCODE = '42501';
  END IF;
  UPDATE public.profiles SET status = new_status, updated_at = now() WHERE id = target AND role <> 'admin';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Account not found' USING ERRCODE = 'P0002';
  END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_set_member_status(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_member_status(uuid, text) TO authenticated;

-- ===== 6. AI assistant: mark AI-made question sets and record each AI request =====
ALTER TABLE public.manual_question_sets
  ADD COLUMN IF NOT EXISTS generator text NOT NULL DEFAULT 'source' CHECK (generator IN ('source', 'ai')),
  ADD COLUMN IF NOT EXISTS instructions text NOT NULL DEFAULT '' CHECK (length(instructions) <= 2000);

CREATE TABLE IF NOT EXISTS public.ai_usage (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('generate', 'refine')),
  material_id text NOT NULL DEFAULT '',
  input_tokens integer NOT NULL DEFAULT 0 CHECK (input_tokens >= 0),
  output_tokens integer NOT NULL DEFAULT 0 CHECK (output_tokens >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_usage_user_created_idx ON public.ai_usage (user_id, created_at DESC);
ALTER TABLE public.ai_usage ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ai_usage FROM anon;
GRANT SELECT, INSERT ON public.ai_usage TO authenticated;
GRANT ALL ON public.ai_usage TO service_role;
DROP POLICY IF EXISTS "Read own AI usage" ON public.ai_usage;
CREATE POLICY "Read own AI usage" ON public.ai_usage FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()) OR public.is_admin());
DROP POLICY IF EXISTS "Insert own AI usage" ON public.ai_usage;
CREATE POLICY "Insert own AI usage" ON public.ai_usage FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()) AND public.is_active_member());
