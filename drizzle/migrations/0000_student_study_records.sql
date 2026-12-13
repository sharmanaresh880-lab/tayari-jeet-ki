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