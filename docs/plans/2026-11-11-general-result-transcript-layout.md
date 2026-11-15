# General result: transcript-centred layout (option B)

Status: implemented 2026-11-11. `npm run check`, `npm test` and `npm run build` pass, apart from one test in the old `.worktrees/pronunciation-practice-mvp` copy that was already failing. The view was checked at 1440×900 with fixture data from session 67750abe; a live session through the worker was not re-run.

## Goal

Make the General speaking result readable in about five seconds without scrolling, in the A5 style used by the dashboard and the learning path. The learner's own transcript, with the issues marked on it, becomes the centre of the page. Every other kind of feedback stays available but starts collapsed.

Three layouts were prototyped against session 67750abe ("Giao tiếp xã hội"). The learner picked option B.

## Constraints

- UI only. No change to the API, schema, worker, assessment prompt or the stored feedback.
- General shows no IELTS band. Transcript-based feedback never judges pronunciation. Words to practise come from the audio analysis (`pronunciation.wordDetails`) and are labelled as such.
- The IELTS result and the Quick Check result are unchanged.
- Copy is Vietnamese `t("…")` keys with English in `src/i18n/en.ts`.
- Respect `prefers-reduced-motion`. Verified at desktop width, and the layout falls back to one column on narrow screens.

## Layout

1. **Header.** Completion badge, headline (same rules as before), the first sentence of `overallFeedback`, and a mustard "next action" card with the derived priority and one primary link (next recommended topic, otherwise "Luyện chủ đề khác"). Guests still get "Luyện phiên mới".
2. **Three tiles.** Words to practise (filters the marks), long pauses with words per minute and fillers, and sentences to fix (filters the marks). A tile is hidden when it has no data.
3. **Transcript stage.** One tab per answer. Each criterion example quote (`criteria.*.example.original`) that appears in the transcript is highlighted and numbered. Words from `wordDetails` are dotted and can be tapped to hear a model pronunciation through the browser's speech synthesis. `/api/tts` only serves session items, so it is not used here. Selecting a mark shows the original and the AI correction in the side column. The recording loads on demand through the existing audio endpoint, with the guest token when needed.
4. **Collapsed details.** Full overall feedback, per-syllable pronunciation, speaking rhythm, criterion feedback, coaching lists with the useful phrase, and progress (XP, daily goal, streak).

Motion: staggered rise on load, a highlighter sweep on the marks, height-animated disclosures and a fade between answer tabs.

## Files

- `src/components/practice/general-result.tsx` and `general-result.css`: new General view.
- `src/components/practice/authorized-audio.tsx`: `AuthorizedAudio` moved out of `result-view.tsx` so both views share it.
- `src/components/practice/result-view.tsx`: delegates General to the new view and drops the old General helpers.
- Removed: `general-pronunciation-card.tsx` and its test, and the old `.general-result*` and `.result-pronunciation-*` CSS in `globals.css`, `friendly-playful.css` and `a5.css`.
- `src/i18n/en.ts`: new keys.

## Verification

- `general-result.test.tsx` covers marking (quotes, words, no match), hidden empty tiles, no band, unavailable audio and rewards.
- The `result-view.test.tsx` IELTS and Quick Check cases still pass.
- `npm run check`, `npm test` and `npm run build`.
- Screenshot the new view at 1440×900 with the session 67750abe data.
