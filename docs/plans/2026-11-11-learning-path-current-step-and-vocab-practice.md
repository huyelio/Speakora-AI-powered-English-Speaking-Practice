# Learning path: current step fix and vocabulary practice

Status: implemented 2026-11-11. `npm run check`, `npm test` and `npm run build` pass, apart from one test in the old `.worktrees/pronunciation-practice-mvp` copy that was already failing. The practice was run in a browser on a preview page with nine questions (eight words plus one missed word) up to the save request. The updated e2e flow and a signed-in save against Supabase were not run.

## Problems

1. **The current step jumps ahead.** `currentStepIndex` picked the first IN_PROGRESS step anywhere. A learner on step 3 (not started) who marked step 5's vocabulary as learned made step 5 current. The road was then drawn as walked up to step 5, and "Hôm nay học gì?" switched to step 5, while steps 3 and 4 were untouched.
2. **Vocabulary needs no practice.** "Mình đã học xong" completed VOCAB in one click, which spec §3.2 allowed ("Người học xác nhận đã học").

## Decisions (from the product owner, 2026-11-11)

- Learners may still work ahead on a later step (spec LP-09, no hard lock). That work is saved, but it never moves the current step.
- VOCAB is done only after a short practice on the step page, checked by the server. GRAMMAR_TIP keeps "Mình đã học xong".

## Design

**Current step.** It is the earliest step that is not COMPLETED. The walked part of the road and the today card follow it. A later step keeps its own IN_PROGRESS status on its node.

**Vocabulary practice** (`src/components/learning-path/vocab-practice.tsx`, rules in `src/modules/learning-path/vocab-practice.ts`):
1. **Learn.** The step's words, as before. Each word can be played through the browser's speech synthesis.
2. **Practise.** One question per word, in random order, with four English options (the word and three other words from the same step):
   - *Meaning*: Vietnamese meaning → English word.
   - *Listening*: hear the word → English word. Used only when the browser has speech synthesis.
3. **Retry wrong answers.** A wrong answer shows the right one, and the word comes back at the end of the queue.
4. **Finish.** When every word has been answered correctly, the client posts `answers` (word → chosen word) to the existing acknowledge route.

**Server check.** For VOCAB, `acknowledgeActivity` accepts the completion only when `answers` covers exactly the snapshot's words and every answer matches. Otherwise it returns `VOCAB_PRACTICE_REQUIRED` (400) and writes nothing. The completion source stays `ACKNOWLEDGED`, so no migration is needed. The check stops a bare click and the old client. It is not anti-cheat, because the words are on the page.

Completions recorded earlier stay DONE (spec §7.6: progress is preserved).

## Files

- `src/modules/learning-path/step-status.ts`, `overview.ts`: current step.
- `src/modules/learning-path/vocab-practice.ts` (new), `http.ts`, `errors.ts`, `repository.ts`, the acknowledge route.
- `src/components/learning-path/vocab-practice.tsx` (new), `step-detail.tsx`, `learning-path.css`.
- `src/i18n/en.ts`, `e2e/learning-path.e2e.ts`.
- Docs: spec §3.2, §7.2, §9 and TC-05 (both spec copies), `docs/architecture/learning-path.md`.

## Verification

- Unit tests: current step with work ahead, the answer check, question building, the repository refusing VOCAB without a passed practice, and route parsing.
- `npm run check`, `npm test`, `npm run build`.
- Screenshot the practice on a step page.
