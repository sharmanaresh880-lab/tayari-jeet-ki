-- Lets students give a saved question set / mock test their own name.
-- Renaming, deleting and removing single questions are done by authenticated server functions
-- that check the set belongs to the signed-in student, so no new browser permissions are needed.
ALTER TABLE public.manual_question_sets
  ADD COLUMN IF NOT EXISTS name text CHECK (name IS NULL OR char_length(name) BETWEEN 1 AND 120);
