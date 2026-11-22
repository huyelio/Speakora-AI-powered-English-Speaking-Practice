# Profile: speaking skill levels

Status: done, 2026-11-20. Unit tests pass; not yet checked against a live assessment.

## Why

The profile's "Kỹ năng tiếng Anh" radar had Listening, Speaking, Reading and Writing axes. The app never measures
listening, reading or writing, and Speaking only got a value from Quick Check or IELTS, so learners mostly saw four
"Not assessed" labels, in English. No assessment gave a score per skill: General feedback per criterion was text only.

## Decisions (agreed with the product owner)

- The axes are the speaking criteria the AI already comments on: **Lưu loát**, **Từ vựng**, **Ngữ pháp**.
- The AI assessment gives each criterion a CEFR `level` (A1–C2), estimated from the transcripts, in General and IELTS.
- ~~No pronunciation axis.~~ Changed 2026-11-21 at the product owner's request: a **Phát âm** axis estimates CEFR
  from the mean Azure accuracy of the analyzed answers in the latest General session (<40 A1, <55 A2, <70 B1, <80 B2,
  <90 C1, else C2). The thresholds are our own rough estimate; learners still see only the level, never the score.
- Quick Check is left out: it gives one overall level, not one per skill.

## What changed

- `assessment/schema.ts`, `general-schema.ts`: `level` in each criterion of the JSON schema sent to OpenAI (required,
  enum A1–C2). The parsers accept it as optional so results stored earlier stay readable, and reject it when invalid;
  `requireLevels` makes it mandatory for new output.
- `ai-gateway/openai.ts`: both prompts ask for a conservative per-criterion CEFR estimate, "not a certification".
- `worker/processors.ts`: parses with `requireLevels`; prompt versions `general-session-v2`, `ielts-session-v4`.
- `practice/repository.ts`, `types.ts`: `CriterionFeedback.level` is carried to `PracticeResult`.
- `profile/english-skills.ts`: reads the last five graded General/IELTS sessions in parallel and takes each skill from
  the newest one that has its level.
- `practice/pronunciation-feedback.ts`: `pronunciationLevel` sets `SpeakingPronunciationFeedback.level` (2026-11-21).
- `components/profile/english-skills.tsx`: four axes (three until 2026-11-21), Vietnamese labels and missing states, a "Luyện nói ngay" link
  when nothing is graded yet.

## Not done

- The result pages do not show the per-criterion level yet.
- The thesis still describes the four-skill radar.
