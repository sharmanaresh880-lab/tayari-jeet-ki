-- Tayari Jeet Ki: complete database setup.
-- Paste this whole file into Supabase Dashboard -> SQL Editor -> New query, then Run. Run it once on a new project.

-- ===== 0000_student_study_records.sql =====
CREATE TABLE public.student_materials (
 user_id uuid NOT NULL,
 material_id text NOT NULL,
 page_index integer NOT NULL DEFAULT 0 CHECK (page_index >= 0),
 completed boolean NOT NULL DEFAULT false,
 note text NOT NULL DEFAULT '' CHECK (length(note) <= 20000),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (user_id, material_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_materials TO authenticated;
GRANT ALL ON public.student_materials TO service_role;
ALTER TABLE public.student_materials ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read own materials" ON public.student_materials FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Insert own materials" ON public.student_materials FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Update own materials" ON public.student_materials FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Delete own materials" ON public.student_materials FOR DELETE TO authenticated USING (user_id = (select auth.uid()));
CREATE TABLE public.quiz_attempts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL,
 topic text NOT NULL,
 answers jsonb NOT NULL,
 score integer NOT NULL CHECK (score >= 0),
 total integer NOT NULL CHECK (total > 0 AND score <= total),
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.quiz_attempts TO authenticated;
GRANT ALL ON public.quiz_attempts TO service_role;
ALTER TABLE public.quiz_attempts ENABLE ROW LEVEL SECURITY;
CREATE INDEX quiz_attempts_user_created_idx ON public.quiz_attempts(user_id, created_at DESC);
CREATE POLICY "Read own quiz attempts" ON public.quiz_attempts FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Insert own quiz attempts" ON public.quiz_attempts FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));

-- ===== 0001_validate_quiz_scores.sql =====
CREATE FUNCTION public.student_quiz_score(answers jsonb) RETURNS integer LANGUAGE sql IMMUTABLE SET search_path = public AS $$
 SELECT (CASE WHEN answers->>'automation-sensor' = 'Sensor' THEN 1 ELSE 0 END) + (CASE WHEN answers->>'robot-tcp' = 'Tool Center Point' THEN 1 ELSE 0 END) + (CASE WHEN answers->>'lean-5s' = '5S' THEN 1 ELSE 0 END);
$$;
REVOKE EXECUTE ON FUNCTION public.student_quiz_score(jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.student_quiz_score(jsonb) TO authenticated, service_role;
ALTER POLICY "Insert own quiz attempts" ON public.quiz_attempts WITH CHECK (user_id = (select auth.uid()) AND total = 3 AND topic = 'Industrial training fundamentals' AND score = public.student_quiz_score(answers));

-- ===== 0002_student_profiles.sql =====
CREATE TABLE public.profiles (
 id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 display_name text NOT NULL DEFAULT '' CHECK(length(display_name) <= 100),
 student_id text NOT NULL DEFAULT '' CHECK(length(student_id) <= 100),
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read own profile" ON public.profiles FOR SELECT TO authenticated USING (id = (select auth.uid()));
CREATE POLICY "Insert own profile" ON public.profiles FOR INSERT TO authenticated WITH CHECK (id = (select auth.uid()));
CREATE POLICY "Update own profile" ON public.profiles FOR UPDATE TO authenticated USING (id = (select auth.uid())) WITH CHECK (id = (select auth.uid()));
CREATE FUNCTION public.create_student_profile() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN INSERT INTO public.profiles(id) VALUES (NEW.id) ON CONFLICT (id) DO NOTHING; RETURN NEW; END;
$$;
REVOKE EXECUTE ON FUNCTION public.create_student_profile() FROM public, anon, authenticated;
CREATE TRIGGER create_student_profile_after_signup AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.create_student_profile();

-- ===== 0003_manual_question_sets.sql =====
CREATE TABLE public.manual_question_sets (
 id uuid PRIMARY KEY,
 user_id uuid NOT NULL,
 material_id text NOT NULL,
 material_title text NOT NULL,
 start_page integer NOT NULL,
 end_page integer NOT NULL,
 format text NOT NULL,
 language text NOT NULL,
 requested_count integer NOT NULL,
 status text NOT NULL DEFAULT 'generating' CHECK(status IN ('generating','completed','failed')),
 questions jsonb NOT NULL DEFAULT '[]',
 error_message text NOT NULL DEFAULT '',
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.manual_question_sets TO authenticated;
GRANT ALL ON public.manual_question_sets TO service_role;
ALTER TABLE public.manual_question_sets ENABLE ROW LEVEL SECURITY;
CREATE INDEX manual_question_sets_owner_created_idx ON public.manual_question_sets(user_id, created_at DESC);
CREATE UNIQUE INDEX manual_question_sets_one_active_idx ON public.manual_question_sets(user_id) WHERE status = 'generating';
CREATE POLICY "Read own question sets" ON public.manual_question_sets FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Insert own question sets" ON public.manual_question_sets FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Update own question sets" ON public.manual_question_sets FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));

-- ===== 0004_robotics_quiz_and_private_access.sql =====
REVOKE ALL ON public.student_materials, public.profiles, public.quiz_attempts, public.manual_question_sets FROM anon;
CREATE FUNCTION public.robotics_quiz_score(answers jsonb) RETURNS integer LANGUAGE sql IMMUTABLE SET search_path = public AS $$
SELECT (CASE WHEN answers->>'robot-tcp' = 'Tool Center Point' THEN 1 ELSE 0 END) + (CASE WHEN answers->>'cobot-safety' = 'A documented application risk assessment' THEN 1 ELSE 0 END) + (CASE WHEN answers->>'amr-navigation' = 'An autonomous mobile robot' THEN 1 ELSE 0 END);
$$;
REVOKE EXECUTE ON FUNCTION public.robotics_quiz_score(jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.robotics_quiz_score(jsonb) TO authenticated, service_role;
ALTER POLICY "Insert own quiz attempts" ON public.quiz_attempts WITH CHECK (user_id = (select auth.uid()) AND total = 3 AND ((topic = 'Industrial training fundamentals' AND score = public.student_quiz_score(answers)) OR (topic = 'Industrial robots, cobots and autonomous robots' AND score = public.robotics_quiz_score(answers))));

-- ===== 0005_four_robotics_mock_topics.sql =====
CREATE FUNCTION public.four_robotics_quiz_score(answers jsonb) RETURNS integer LANGUAGE sql IMMUTABLE SET search_path = public AS $$ SELECT (CASE WHEN answers->>'robot-tcp' = 'Tool Center Point' THEN 1 ELSE 0 END) + (CASE WHEN answers->>'cobot-safety' = 'A documented application risk assessment' THEN 1 ELSE 0 END) + (CASE WHEN answers->>'amr-navigation' = 'An autonomous mobile robot' THEN 1 ELSE 0 END) + (CASE WHEN answers->>'welding-safety' = 'Suitable guarding and protection from arc radiation' THEN 1 ELSE 0 END); $$;
REVOKE ALL ON FUNCTION public.four_robotics_quiz_score(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.four_robotics_quiz_score(jsonb) TO authenticated, service_role;
ALTER POLICY "Insert own quiz attempts" ON public.quiz_attempts WITH CHECK (user_id = (SELECT auth.uid()) AND ((total = 3 AND ((topic = 'Industrial training fundamentals' AND score = public.student_quiz_score(answers)) OR (topic = 'Industrial robots, cobots and autonomous robots' AND score = public.robotics_quiz_score(answers)))) OR (total = 4 AND topic = 'Industrial Robots, Cobots, AMR and Welding Robots' AND score = public.four_robotics_quiz_score(answers))));

