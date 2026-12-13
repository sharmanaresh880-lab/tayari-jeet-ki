REVOKE ALL ON public.student_materials, public.profiles, public.quiz_attempts, public.manual_question_sets FROM anon;
CREATE FUNCTION public.robotics_quiz_score(answers jsonb) RETURNS integer LANGUAGE sql IMMUTABLE SET search_path = public AS $$
SELECT (CASE WHEN answers->>'robot-tcp' = 'Tool Center Point' THEN 1 ELSE 0 END) + (CASE WHEN answers->>'cobot-safety' = 'A documented application risk assessment' THEN 1 ELSE 0 END) + (CASE WHEN answers->>'amr-navigation' = 'An autonomous mobile robot' THEN 1 ELSE 0 END);
$$;
REVOKE EXECUTE ON FUNCTION public.robotics_quiz_score(jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.robotics_quiz_score(jsonb) TO authenticated, service_role;
ALTER POLICY "Insert own quiz attempts" ON public.quiz_attempts WITH CHECK (user_id = (select auth.uid()) AND total = 3 AND ((topic = 'Industrial training fundamentals' AND score = public.student_quiz_score(answers)) OR (topic = 'Industrial robots, cobots and autonomous robots' AND score = public.robotics_quiz_score(answers))));