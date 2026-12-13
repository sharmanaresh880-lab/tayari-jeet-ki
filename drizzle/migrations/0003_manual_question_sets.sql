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