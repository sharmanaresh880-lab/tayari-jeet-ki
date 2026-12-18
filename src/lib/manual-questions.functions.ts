import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { saveSetInput } from './manual-questions';

/**
 * Saves a practice set the student's browser made from a built-in manual or a lab file.
 * Questions are made in the browser so the server stays light; this only checks and saves.
 * A lab file must be one the student can see (row-level security decides), and its real title is used.
 */
export const saveQuestionSet = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator(saveSetInput)
  .handler(async ({ data, context }) => {
    let title = data.materialTitle;
    if (data.materialId.startsWith('lab:')) {
      const { data: file, error } = await context.supabase.from('lab_content').select('id, title, kind').eq('id', data.materialId.slice(4)).maybeSingle();
      if (error || !file || (file.kind !== 'file' && file.kind !== 'link')) throw new Error('This file is not available to you.');
      title = file.title.slice(0, 200);
    }
    const { data: existing, error: readError } = await context.supabase.from('manual_question_sets').select().eq('id', data.id).maybeSingle();
    if (readError) throw new Error('Unable to check saved questions.');
    if (existing) return existing;
    const { data: saved, error } = await context.supabase.from('manual_question_sets').insert({
      id: data.id, user_id: context.userId, material_id: data.materialId, material_title: title,
      start_page: data.startPage, end_page: data.endPage, requested_count: data.questions.length,
      format: data.format, language: data.language, questions: data.questions, status: 'completed',
    }).select().single();
    if (error || !saved) throw new Error('The questions could not be saved. Check your question bank, then try again.');
    return saved;
  });
