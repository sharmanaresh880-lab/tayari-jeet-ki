import { z } from 'zod';

/** Shared by the Question Bank screen and the server functions that change saved sets. */
export const renameSetInput = z.object({ setId: z.string().uuid(), name: z.string().trim().min(1, 'Enter a name.').max(120, 'Use at most 120 characters.') });
export const deleteSetInput = z.object({ setId: z.string().uuid() });
export const removeQuestionInput = z.object({ setId: z.string().uuid(), index: z.number().int().min(0).max(199), question: z.string().max(2000) });

/** The name shown for a saved set: the student's own name for it, else the manual's title. */
export function setTitle(set: { name?: string | null; material_title: string }) {
  return set.name?.trim() || set.material_title;
}
