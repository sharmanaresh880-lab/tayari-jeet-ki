CREATE FUNCTION public.student_quiz_score(answers jsonb) RETURNS integer LANGUAGE sql IMMUTABLE SET search_path = public AS $$
 SELECT (CASE WHEN answers->>'automation-sensor' = 'Sensor' THEN 1 ELSE 0 END) + (CASE WHEN answers->>'robot-tcp' = 'Tool Center Point' THEN 1 ELSE 0 END) + (CASE WHEN answers->>'lean-5s' = '5S' THEN 1 ELSE 0 END);
$$;
REVOKE EXECUTE ON FUNCTION public.student_quiz_score(jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.student_quiz_score(jsonb) TO authenticated, service_role;
ALTER POLICY "Insert own quiz attempts" ON public.quiz_attempts WITH CHECK (user_id = (select auth.uid()) AND total = 3 AND topic = 'Industrial training fundamentals' AND score = public.student_quiz_score(answers));