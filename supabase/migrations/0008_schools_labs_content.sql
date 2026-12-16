-- Tayari Jeet Ki: Schools -> Labs, lab-wise accounts, staff content and the lab question bank.
-- Run once in Supabase Dashboard -> SQL Editor, AFTER 0006 and 0007. Safe to run again.
--
-- What it does
--   * schools / labs tables, filled with the TATA IIS list (7 schools, 13 labs)
--   * profiles.lab_id: every student and staff member belongs to one lab
--   * lab_content: files, notes and links that staff add for their lab
--   * lab_questions: the lab question bank used by the offline practice-test generator
--   * a private storage bucket "lab-content" for uploaded files (50 MB per file)
--   * access rules: students see only their own lab; staff add, edit and delete only in their own lab;
--     the admin sees and manages every lab

-- ===== 1. Schools and labs =====
CREATE TABLE IF NOT EXISTS public.schools (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE CHECK (char_length(name) BETWEEN 2 AND 120),
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.labs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 120),
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (school_id, name)
);
CREATE INDEX IF NOT EXISTS labs_school_id_idx ON public.labs(school_id);

INSERT INTO public.schools (name, sort_order) VALUES
  ('School of Intelligent Automation & Robotics', 1),
  ('School of Precision Manufacturing', 2),
  ('School of Metal Joining', 3),
  ('School of Future Mobility', 4),
  ('School of Energy', 5),
  ('School of Digital Applications', 6),
  ('School of Human Excellence', 7)
ON CONFLICT (name) DO NOTHING;

INSERT INTO public.labs (school_id, name, sort_order)
SELECT s.id, l.lab, l.ord FROM (VALUES
  ('School of Intelligent Automation & Robotics', 'Mechatronics', 1),
  ('School of Intelligent Automation & Robotics', 'Industrial Robotics', 2),
  ('School of Intelligent Automation & Robotics', 'Industrial Automation', 3),
  ('School of Intelligent Automation & Robotics', 'Cobot / AMR', 4),
  ('School of Intelligent Automation & Robotics', 'Electrical Switch Gear', 5),
  ('School of Precision Manufacturing', '3D Printing', 1),
  ('School of Precision Manufacturing', 'CNC Machining', 2),
  ('School of Precision Manufacturing', 'Metrology', 3),
  ('School of Metal Joining', 'Welding (M&R)', 1),
  ('School of Future Mobility', 'EV', 1),
  ('School of Energy', 'Battery Systems', 1),
  ('School of Digital Applications', 'CAD / CAM / CAE', 1),
  ('School of Human Excellence', 'Human Intelligence Lab', 1)
) AS l(school, lab, ord)
JOIN public.schools s ON s.name = l.school
ON CONFLICT (school_id, name) DO NOTHING;

-- The sign-up page lists schools and labs before anyone signs in, so they are readable by everyone.
ALTER TABLE public.schools ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.labs ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.schools, public.labs TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.schools, public.labs TO authenticated;
GRANT ALL ON public.schools, public.labs TO service_role;
-- Policies from the earlier stand-alone schools file (if it was run) are replaced here.
DROP POLICY IF EXISTS "schools readable" ON public.schools;
DROP POLICY IF EXISTS "labs readable" ON public.labs;
DROP POLICY IF EXISTS "schools admin write" ON public.schools;
DROP POLICY IF EXISTS "labs admin write" ON public.labs;
DROP POLICY IF EXISTS "Anyone reads schools" ON public.schools;
CREATE POLICY "Anyone reads schools" ON public.schools FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "Anyone reads labs" ON public.labs;
CREATE POLICY "Anyone reads labs" ON public.labs FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "Admin manages schools" ON public.schools;
CREATE POLICY "Admin manages schools" ON public.schools FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "Admin manages labs" ON public.labs;
CREATE POLICY "Admin manages labs" ON public.labs FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ===== 2. Every account belongs to one lab =====
-- ON DELETE RESTRICT: a lab that still has people in it cannot be deleted by accident.
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS lab_id uuid REFERENCES public.labs(id) ON DELETE RESTRICT;
CREATE INDEX IF NOT EXISTS profiles_lab_id_idx ON public.profiles(lab_id);

CREATE OR REPLACE FUNCTION public.my_lab_id() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT lab_id FROM public.profiles WHERE id = auth.uid() AND status = 'active';
$$;
-- True for the admin, and for active staff whose own lab is this lab.
CREATE OR REPLACE FUNCTION public.manages_lab(target_lab uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND status = 'active'
      AND (role = 'admin' OR (role = 'staff' AND lab_id = target_lab))
  );
$$;
REVOKE EXECUTE ON FUNCTION public.my_lab_id(), public.manages_lab(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.my_lab_id(), public.manages_lab(uuid) TO authenticated;

-- New accounts take the lab chosen on the sign-up page (sent as user metadata). Staff requests get
-- their lab from the server function. A lab id that does not exist is ignored, never an error.
CREATE OR REPLACE FUNCTION public.create_student_profile() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  is_staff boolean := coalesce(NEW.raw_app_meta_data ->> 'signup_role', '') = 'staff';
  chosen_lab uuid;
BEGIN
  BEGIN
    chosen_lab := nullif(NEW.raw_user_meta_data ->> 'lab_id', '')::uuid;
  EXCEPTION WHEN invalid_text_representation THEN
    chosen_lab := NULL;
  END;
  IF chosen_lab IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.labs WHERE id = chosen_lab) THEN
    chosen_lab := NULL;
  END IF;
  INSERT INTO public.profiles (id, email, display_name, role, status, lab_id)
  VALUES (
    NEW.id,
    coalesce(NEW.email, ''),
    left(coalesce(NEW.raw_user_meta_data ->> 'display_name', ''), 100),
    CASE WHEN is_staff THEN 'staff' ELSE 'student' END,
    CASE WHEN is_staff THEN 'pending' ELSE 'active' END,
    chosen_lab
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.create_student_profile() FROM public, anon, authenticated;

-- An account with no lab yet (older accounts, Google sign-in) chooses it once. After that only the
-- admin can move someone to another lab.
CREATE OR REPLACE FUNCTION public.set_my_lab(new_lab uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.labs WHERE id = new_lab) THEN
    RAISE EXCEPTION 'Lab not found' USING ERRCODE = 'P0002';
  END IF;
  UPDATE public.profiles SET lab_id = new_lab, updated_at = now()
  WHERE id = auth.uid() AND (lab_id IS NULL OR role = 'admin');
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Your lab is already set. Ask the admin to change it.' USING ERRCODE = '42501';
  END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.set_my_lab(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.set_my_lab(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_set_member_lab(target uuid, new_lab uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only the admin can change a lab' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.labs WHERE id = new_lab) THEN
    RAISE EXCEPTION 'Lab not found' USING ERRCODE = 'P0002';
  END IF;
  UPDATE public.profiles SET lab_id = new_lab, updated_at = now() WHERE id = target;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Account not found' USING ERRCODE = 'P0002';
  END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_set_member_lab(uuid, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_member_lab(uuid, uuid) TO authenticated;

-- ===== 3. Staff content: files, notes and links =====
CREATE TABLE IF NOT EXISTS public.lab_content (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lab_id uuid NOT NULL REFERENCES public.labs(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('file', 'note', 'link')),
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 200),
  topic text NOT NULL DEFAULT '' CHECK (char_length(topic) <= 120),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 2000),
  body text NOT NULL DEFAULT '' CHECK (char_length(body) <= 100000),
  url text NOT NULL DEFAULT '' CHECK (char_length(url) <= 2000),
  file_path text NOT NULL DEFAULT '' CHECK (char_length(file_path) <= 500),
  file_name text NOT NULL DEFAULT '' CHECK (char_length(file_name) <= 300),
  file_type text NOT NULL DEFAULT '' CHECK (char_length(file_type) <= 200),
  file_size bigint NOT NULL DEFAULT 0 CHECK (file_size >= 0),
  hidden boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS lab_content_lab_idx ON public.lab_content(lab_id, created_at DESC);

-- ===== 4. Lab question bank =====
CREATE TABLE IF NOT EXISTS public.lab_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lab_id uuid NOT NULL REFERENCES public.labs(id) ON DELETE CASCADE,
  topic text NOT NULL DEFAULT 'General' CHECK (char_length(topic) BETWEEN 1 AND 120),
  question text NOT NULL CHECK (char_length(question) BETWEEN 3 AND 2000),
  options jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(options) = 'array' AND jsonb_array_length(options) <= 6),
  answer text NOT NULL CHECK (char_length(answer) BETWEEN 1 AND 2000),
  explanation text NOT NULL DEFAULT '' CHECK (char_length(explanation) <= 3000),
  difficulty text NOT NULL DEFAULT 'Medium' CHECK (difficulty IN ('Easy', 'Medium', 'Hard')),
  hidden boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS lab_questions_lab_idx ON public.lab_questions(lab_id, topic);

-- ===== 5. Who can see and change content =====
ALTER TABLE public.lab_content ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lab_questions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.lab_content, public.lab_questions FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.lab_content, public.lab_questions TO authenticated;
GRANT ALL ON public.lab_content, public.lab_questions TO service_role;

DROP POLICY IF EXISTS "Lab members read content" ON public.lab_content;
CREATE POLICY "Lab members read content" ON public.lab_content FOR SELECT TO authenticated
  USING (public.manages_lab(lab_id) OR (lab_id = public.my_lab_id() AND NOT hidden));
DROP POLICY IF EXISTS "Lab staff add content" ON public.lab_content;
CREATE POLICY "Lab staff add content" ON public.lab_content FOR INSERT TO authenticated
  WITH CHECK (public.manages_lab(lab_id));
DROP POLICY IF EXISTS "Lab staff change content" ON public.lab_content;
CREATE POLICY "Lab staff change content" ON public.lab_content FOR UPDATE TO authenticated
  USING (public.manages_lab(lab_id)) WITH CHECK (public.manages_lab(lab_id));
DROP POLICY IF EXISTS "Lab staff delete content" ON public.lab_content;
CREATE POLICY "Lab staff delete content" ON public.lab_content FOR DELETE TO authenticated
  USING (public.manages_lab(lab_id));

DROP POLICY IF EXISTS "Lab members read questions" ON public.lab_questions;
CREATE POLICY "Lab members read questions" ON public.lab_questions FOR SELECT TO authenticated
  USING (public.manages_lab(lab_id) OR (lab_id = public.my_lab_id() AND NOT hidden));
DROP POLICY IF EXISTS "Lab staff add questions" ON public.lab_questions;
CREATE POLICY "Lab staff add questions" ON public.lab_questions FOR INSERT TO authenticated
  WITH CHECK (public.manages_lab(lab_id));
DROP POLICY IF EXISTS "Lab staff change questions" ON public.lab_questions;
CREATE POLICY "Lab staff change questions" ON public.lab_questions FOR UPDATE TO authenticated
  USING (public.manages_lab(lab_id)) WITH CHECK (public.manages_lab(lab_id));
DROP POLICY IF EXISTS "Lab staff delete questions" ON public.lab_questions;
CREATE POLICY "Lab staff delete questions" ON public.lab_questions FOR DELETE TO authenticated
  USING (public.manages_lab(lab_id));

-- Staff of a lab see their own lab's students and scores (read only). The admin already sees everyone.
DROP POLICY IF EXISTS "Lab staff read lab profiles" ON public.profiles;
CREATE POLICY "Lab staff read lab profiles" ON public.profiles FOR SELECT TO authenticated
  USING (lab_id IS NOT NULL AND public.manages_lab(lab_id));
DROP POLICY IF EXISTS "Lab staff read lab attempts" ON public.quiz_attempts;
CREATE POLICY "Lab staff read lab attempts" ON public.quiz_attempts FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = quiz_attempts.user_id AND p.lab_id IS NOT NULL AND public.manages_lab(p.lab_id)));

-- ===== 6. Private file storage, one folder per lab: lab-content/<lab id>/<file> =====
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('lab-content', 'lab-content', false, 52428800)
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = 52428800;

DROP POLICY IF EXISTS "Lab members read lab files" ON storage.objects;
CREATE POLICY "Lab members read lab files" ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'lab-content' AND (
      public.is_admin()
      OR EXISTS (
        SELECT 1 FROM public.lab_content c
        WHERE c.file_path = storage.objects.name
          AND (public.manages_lab(c.lab_id) OR (c.lab_id = public.my_lab_id() AND NOT c.hidden))
      )
    )
  );
DROP POLICY IF EXISTS "Lab staff upload lab files" ON storage.objects;
CREATE POLICY "Lab staff upload lab files" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'lab-content' AND EXISTS (
      SELECT 1 FROM public.labs l WHERE l.id::text = (storage.foldername(storage.objects.name))[1] AND public.manages_lab(l.id)
    )
  );
DROP POLICY IF EXISTS "Lab staff delete lab files" ON storage.objects;
CREATE POLICY "Lab staff delete lab files" ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'lab-content' AND EXISTS (
      SELECT 1 FROM public.labs l WHERE l.id::text = (storage.foldername(storage.objects.name))[1] AND public.manages_lab(l.id)
    )
  );

-- ===== 7. Check: should list 7 schools and 13 labs =====
SELECT s.name AS school, l.name AS lab
FROM public.labs l JOIN public.schools s ON s.id = l.school_id
ORDER BY s.sort_order, l.sort_order;
