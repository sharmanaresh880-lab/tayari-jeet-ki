import { createServerFn } from '@tanstack/react-start';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import {
  aiGenerateInput, aiRefineInput, aiSaveInput, aiLimits, aiSourcePages, checkAiQuestions,
  aiSystemPrompt, aiTaskText, aiSourceText, type AiGenerateRequest,
} from './ai-questions';

type Db = SupabaseClient<Database>;

async function loadSource(req: AiGenerateRequest) {
  const { importedStudyMaterials } = await import('./imported-study-materials');
  const material = importedStudyMaterials.find((m) => m.id === req.materialId);
  if (!material) throw new Error('Manual not found.');
  return { material, pages: aiSourcePages(material, req.startPage, req.endPage) };
}

/** Only active accounts may use the assistant, and each account has a daily request limit. */
async function checkAllowance(supabase: Db, userId: string) {
  const { data: profile, error } = await supabase.from('profiles').select('status').eq('id', userId).maybeSingle();
  if (error || !profile) throw new Error('Unable to check your account. Please retry.');
  if (profile.status !== 'active') throw new Error('Your account is not active yet.');
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count, error: countError } = await supabase
    .from('ai_usage').select('id', { count: 'exact', head: true }).eq('user_id', userId).gte('created_at', since);
  if (countError) throw new Error('Unable to check your AI usage. Please retry.');
  if ((count ?? 0) >= aiLimits.requestsPerDay) {
    throw new Error(`You have used all ${aiLimits.requestsPerDay} AI requests for today. Try again tomorrow, or use the free source-based generator.`);
  }
}

async function askClaude(sourceText: string, task: string) {
  const [{ default: Anthropic }, { betaZodOutputFormat }, z] = await Promise.all([
    import('@anthropic-ai/sdk'),
    import('@anthropic-ai/sdk/helpers/beta/zod'),
    import('zod/v4'),
  ]);
  const output = z.object({
    assistantNote: z.string(),
    questions: z.array(z.object({
      question: z.string(),
      options: z.array(z.string()),
      answer: z.string(),
      explanation: z.string(),
      sourcePage: z.number().int(),
      sourceQuote: z.string(),
    })),
  });

  const client = new Anthropic(); // reads ANTHROPIC_API_KEY from the server environment
  try {
    const response = await client.beta.messages.parse({
      model: 'claude-opus-5-5',
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'medium', format: betaZodOutputFormat(output) },
      system: aiSystemPrompt,
      messages: [{
        role: 'user',
        content: [
          // The manual pages come first and are cached, so "refine" requests on the same pages cost less.
          { type: 'text', text: sourceText, cache_control: { type: 'ephemeral' } },
          { type: 'text', text: task },
        ],
      }],
    });
    if (response.stop_reason === 'refusal') throw new Error('The AI assistant declined this request. Try different pages or instructions.');
    if (response.stop_reason === 'max_tokens') throw new Error('The answer was too long. Ask for fewer questions.');
    if (!response.parsed_output) throw new Error('The AI assistant returned an unreadable answer. Please retry.');
    return {
      result: response.parsed_output,
      usage: {
        input: (response.usage.input_tokens ?? 0) + (response.usage.cache_read_input_tokens ?? 0) + (response.usage.cache_creation_input_tokens ?? 0),
        output: response.usage.output_tokens ?? 0,
      },
    };
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) {
      console.error('[ai] Anthropic authentication failed - check ANTHROPIC_API_KEY');
      throw new Error('The AI assistant is not set up yet. Ask the admin to add the API key.');
    }
    if (error instanceof Anthropic.RateLimitError) throw new Error('The AI assistant is busy. Please wait a minute and retry.');
    if (error instanceof Anthropic.APIConnectionError) throw new Error('Could not reach the AI service. Check the internet connection and retry.');
    if (error instanceof Anthropic.APIError) {
      console.error('[ai] API error', error.status, error.message);
      throw new Error('The AI assistant had a problem. Please retry.');
    }
    throw error;
  }
}

async function recordUsage(supabase: Db, userId: string, kind: 'generate' | 'refine', materialId: string, usage: { input: number; output: number }) {
  const { error } = await supabase.from('ai_usage').insert({ user_id: userId, kind, material_id: materialId, input_tokens: usage.input, output_tokens: usage.output });
  if (error) console.error('[ai] usage not recorded', error.message);
}

export const generateAiQuestions = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator(aiGenerateInput)
  .handler(async ({ data, context }) => {
    await checkAllowance(context.supabase, context.userId);
    const { material, pages } = await loadSource(data);
    const { result, usage } = await askClaude(aiSourceText(material.title, pages), aiTaskText(data, material.title, data.language));
    await recordUsage(context.supabase, context.userId, 'generate', material.id, usage);
    const { kept, dropped } = checkAiQuestions(result.questions, pages, data.format);
    return { questions: kept, dropped, note: result.assistantNote };
  });

export const refineAiQuestions = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator(aiRefineInput)
  .handler(async ({ data, context }) => {
    await checkAllowance(context.supabase, context.userId);
    const { material, pages } = await loadSource(data);
    const task = [
      aiTaskText(data, material.title, data.language),
      'Here is the current draft as JSON:',
      JSON.stringify(data.draft),
      `Change it as the person asks, keeping the same rules, and return the complete updated list (around ${data.count} questions unless they ask otherwise, never more than ${aiLimits.maxQuestions}). Their request:`,
      data.feedback,
    ].join('\n\n');
    const { result, usage } = await askClaude(aiSourceText(material.title, pages), task);
    await recordUsage(context.supabase, context.userId, 'refine', material.id, usage);
    const { kept, dropped } = checkAiQuestions(result.questions.slice(0, aiLimits.maxQuestions), pages, data.format);
    return { questions: kept, dropped, note: result.assistantNote };
  });

/** Re-checks every question against the manual before saving, so edited drafts can't add unsupported content. */
export const saveAiQuestionSet = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator(aiSaveInput)
  .handler(async ({ data, context }) => {
    const { material, pages } = await loadSource(data);
    const { kept } = checkAiQuestions(data.questions, pages, data.format);
    if (kept.length !== data.questions.length) throw new Error('Some questions no longer match the manual. Ask the assistant to regenerate them.');
    const { data: saved, error } = await context.supabase.from('manual_question_sets').insert({
      id: data.id, user_id: context.userId, material_id: material.id, material_title: material.title,
      start_page: data.startPage, end_page: data.endPage, format: data.format, language: data.language,
      requested_count: kept.length, status: 'completed', questions: kept, generator: 'ai',
      instructions: data.instructions,
    }).select().single();
    if (error?.code === '23505') {
      const existing = await context.supabase.from('manual_question_sets').select().eq('id', data.id).single();
      if (existing.data) return existing.data;
    }
    if (error || !saved) throw new Error('The question set could not be saved. Please retry.');
    return saved;
  });

/** Whether the AI assistant is set up on this server (an Anthropic API key is configured). */
export const aiAssistantStatus = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async () => ({ available: Boolean(process.env['ANTHROPIC_API_KEY']?.trim()) }));
