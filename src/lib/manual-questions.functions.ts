import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { generationInput, labFileGenerationInput, labMaterialId, manualPages } from './manual-questions';
import { createFreeQuestions } from './free-practice';

export const generateManualQuestions = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator(generationInput)
  .handler(async ({ data, context }) => {
    const { importedStudyMaterials } = await import('./imported-study-materials');
    const material = importedStudyMaterials.find(m => m.id === data.materialId);
    if (!material) throw new Error('Manual not found.');
    const pages = manualPages(material, data.startPage, data.endPage);
    const { data: existing, error: readError } = await context.supabase.from('manual_question_sets').select().eq('id', data.id).maybeSingle();
    if (readError) throw new Error('Unable to check saved generation.');
    if (existing) return existing;
    const { data: job, error: insertError } = await context.supabase.from('manual_question_sets').insert({
      id: data.id, user_id: context.userId, material_id: material.id, material_title: material.title,
      start_page: data.startPage, end_page: data.endPage, requested_count: data.count, format: data.format, language: data.language,
    }).select().single();
    if (insertError || !job) throw new Error('Another generation is already running. Check your question bank before starting again.');
    try {
      const questions = createFreeQuestions(pages, data.count, data.format, data.language);
      const { data: saved, error } = await context.supabase.from('manual_question_sets').update({ questions, status: 'completed' }).eq('id', job.id).select().single();
      if (error) throw new Error('Generated questions could not be saved. Check the question bank before trying again.');
      return saved;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Generation failed. No questions were added.';
      const { data: failed, error: saveError } = await context.supabase.from('manual_question_sets').update({ status: 'failed', error_message: message }).eq('id', job.id).select().single();
      if (saveError || !failed) throw new Error('Unable to confirm generation status. Check the question bank before starting again.');
      return failed;
    }
  });

/**
 * Practice questions from a file staff uploaded to the student's lab. The student must be able to
 * see that file (row-level security decides), and the set is saved as their own, like any other set.
 */
export const generateLabFileQuestions = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator(labFileGenerationInput)
  .handler(async ({ data, context }) => {
    const { data: file, error: fileError } = await context.supabase.from('lab_content').select('id, title, kind').eq('id', data.contentId).maybeSingle();
    if (fileError || !file || file.kind !== 'file') throw new Error('This file is not available to you.');
    if (data.pages.map(p => p.text).join('').trim().length < 100) throw new Error('These pages contain too little readable text. Choose another section.');
    const { data: existing, error: readError } = await context.supabase.from('manual_question_sets').select().eq('id', data.id).maybeSingle();
    if (readError) throw new Error('Unable to check saved generation.');
    if (existing) return existing;
    const { data: job, error: insertError } = await context.supabase.from('manual_question_sets').insert({
      id: data.id, user_id: context.userId, material_id: labMaterialId(file.id), material_title: file.title.slice(0, 200),
      start_page: data.startPage, end_page: data.endPage, requested_count: data.count, format: data.format, language: data.language,
    }).select().single();
    if (insertError || !job) throw new Error('Another generation is already running. Check your question bank before starting again.');
    try {
      const questions = createFreeQuestions(data.pages, data.count, data.format, data.language);
      const { data: saved, error } = await context.supabase.from('manual_question_sets').update({ questions, status: 'completed' }).eq('id', job.id).select().single();
      if (error) throw new Error('Generated questions could not be saved. Check the question bank before trying again.');
      return saved;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Generation failed. No questions were added.';
      const { data: failed, error: saveError } = await context.supabase.from('manual_question_sets').update({ status: 'failed', error_message: message }).eq('id', job.id).select().single();
      if (saveError || !failed) throw new Error('Unable to confirm generation status. Check the question bank before starting again.');
      return failed;
    }
  });
