# Project rules

- Keep original revision-note content and library filtering in the browser-safe study-materials module, separate from the portal screen, so the same materials serve browsing, reading and downloads.
- Keep the study library as a focused bookshelf component; bundled notes are read-only content and must not imply persistent user uploads.
- Store imported originals and page previews as asset pointers; keep full extracted slide/page text separate from their catalog metadata so reading never truncates long presentations.
- Render imported documents with the dedicated paginated reader, preserving PDF page images rather than treating presentations as generated notes; the portal offers reading only, with no download or open-original buttons.
- Keep student identity in the root student-session provider and scope query keys to the authenticated UUID; this prevents records leaking across sign-in changes.
- Store per-material progress and notes in student_materials, profiles in profiles, and submitted scores in quiz_attempts with owner-only RLS; browser storage is not durable student data.
- Grade the fixed fundamentals quiz through an authenticated server function and matching database score policy; clients cannot persist fabricated scores.
- Keep reading position controlled by StudentMaterial and serialize partial saved-record writes; page changes must not erase notes or completion state.

- Generate source-based completion exercises through the authenticated server function without AI calls; validate original source quotes before saving owner-scoped sets.
- Persist generation IDs before creating questions and return existing jobs for duplicate requests; this prevents duplicate saved sets.
- Share practice-set bounds between the generation form and server validation, and keep short originals readable but ineligible for oversized generation; this prevents mismatched limits and fabricated source pages.
- Use one language catalog for generation validation and selectors, preserve source quotes in their original language, and reuse saved manual generation for test creation; this prevents fake translations and unsourced test papers.
- Apply bundled portal dictionaries only on explicit language application, fall back transparently to original labels, and retain canonical answer values; student language changes must not call paid AI.
- Start browser speech recognition and read-aloud only from student actions, keep text and manual submission available, and stop speech on unmount; this preserves accessible alternatives without involuntary microphone access.

- Use the robotics-materials catalog for portal browsing and classify uploaded applications within the three robotics domains; retain all original files while excluding unrelated starter notes.
- Centralize sign-out in the student-session provider, cancel identity-scoped reads before clearing their cache, and replace navigation history; student changes must never retain prior private screens.
- Keep password recovery on a public dedicated route, allow password updates only after a recovery session, and preserve email confirmation and managed provider sign-in.

- Keep credit-free exercise generation in a pure browser-safe module with localized prompts and original-language source text; deterministic generation remains independently testable.

- Every student and staff account belongs to one lab (profiles.lab_id, School → Lab). Scope lab content, lab questions and files by lab in row-level security (my_lab_id / manages_lab); the browser-side lab check at sign-in is for clarity, never the only guard.
- Staff add, edit, hide and delete content only in their own lab; only the admin changes an account's lab, manages schools/labs and can switch to any lab.
- Build practice tests from lab_questions in the pure browser-safe lab-practice module so they work offline; re-mark on the server from database questions before saving any score.
- The AI question assistant was removed; do not add paid or AI calls back without the user asking.
