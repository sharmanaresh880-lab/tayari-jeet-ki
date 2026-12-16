-- Tayari Jeet Ki: only a lab's own staff (and the admin, for the admin's own lab) can add, change or
-- delete that lab's content. The admin can still SEE every lab and manage people, schools and labs.
-- Also lets each lab remove built-in manuals from its bookshelf (and restore them later).
-- Run once in Supabase Dashboard -> SQL Editor, AFTER 0008. Safe to run again.

-- ===== 1. Changing content: own lab only, for staff AND the admin =====
CREATE OR REPLACE FUNCTION public.manages_lab(target_lab uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND status = 'active'
      AND role IN ('staff', 'admin') AND lab_id = target_lab
  );
$$;

-- ===== 2. Reading: the admin may look at every lab (read only) =====
DROP POLICY IF EXISTS "Lab members read content" ON public.lab_content;
CREATE POLICY "Lab members read content" ON public.lab_content FOR SELECT TO authenticated
  USING (public.is_admin() OR public.manages_lab(lab_id) OR (lab_id = public.my_lab_id() AND NOT hidden));
DROP POLICY IF EXISTS "Lab members read questions" ON public.lab_questions;
CREATE POLICY "Lab members read questions" ON public.lab_questions FOR SELECT TO authenticated
  USING (public.is_admin() OR public.manages_lab(lab_id) OR (lab_id = public.my_lab_id() AND NOT hidden));
-- (Files: "Lab members read lab files" already lets the admin read every lab's files.)

-- ===== 3. Built-in manuals a lab has removed from its bookshelf =====
CREATE TABLE IF NOT EXISTS public.lab_hidden_manuals (
  lab_id uuid NOT NULL REFERENCES public.labs(id) ON DELETE CASCADE,
  material_id text NOT NULL CHECK (char_length(material_id) BETWEEN 1 AND 200),
  hidden_by uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (lab_id, material_id)
);
ALTER TABLE public.lab_hidden_manuals ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.lab_hidden_manuals FROM anon;
GRANT SELECT, INSERT, DELETE ON public.lab_hidden_manuals TO authenticated;
GRANT ALL ON public.lab_hidden_manuals TO service_role;
DROP POLICY IF EXISTS "Lab members read removed manuals" ON public.lab_hidden_manuals;
CREATE POLICY "Lab members read removed manuals" ON public.lab_hidden_manuals FOR SELECT TO authenticated
  USING (public.is_admin() OR lab_id = public.my_lab_id());
DROP POLICY IF EXISTS "Lab staff remove manuals" ON public.lab_hidden_manuals;
CREATE POLICY "Lab staff remove manuals" ON public.lab_hidden_manuals FOR INSERT TO authenticated
  WITH CHECK (public.manages_lab(lab_id));
DROP POLICY IF EXISTS "Lab staff restore manuals" ON public.lab_hidden_manuals;
CREATE POLICY "Lab staff restore manuals" ON public.lab_hidden_manuals FOR DELETE TO authenticated
  USING (public.manages_lab(lab_id));

-- ===== 4. Check: who manages which lab (staff and admin, one lab each) =====
SELECT p.email, p.role, coalesce(l.name, '(no lab yet)') AS manages_lab
FROM public.profiles p LEFT JOIN public.labs l ON l.id = p.lab_id
WHERE p.role IN ('staff', 'admin') AND p.status = 'active'
ORDER BY p.role, p.email;
