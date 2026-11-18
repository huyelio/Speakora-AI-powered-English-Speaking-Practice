# Implementation Plans

- [Guest Quick Check and 24-hour guest sessions](2026-11-16-guest-quick-check.md): guests take the Quick Check from a public page, guest identity moves from per-session Bearer tokens to an HttpOnly cookie backed by `guest_sessions` that expires after 24 hours, the worker skips expired guest jobs, and expired guest data and audio are purged. Done; verified on the live project except a recorded run in the browser.
- [Grammar library](2026-11-15-grammar-library.md): admins write, publish, hide and delete short grammar lessons (patterns with examples, optional common mistakes, self-check quiz and speaking prompt), learners study them at /grammar, and each roadmap step's grammar activity is now a library lesson snapshotted at confirm. Code done; migration, seed and browser checks pending.
- [Learning path: current step fix and vocabulary practice](2026-11-11-learning-path-current-step-and-vocab-practice.md): work done ahead on a later step no longer moves the current step or the road, and a step's vocabulary is completed by a short server-checked practice instead of one click.
- [General result: transcript-centred layout](2026-11-11-general-result-transcript-layout.md): the General speaking result opens on a five-second summary with one next action, then the learner's transcript with AI correction quotes and words to practise marked inline; other feedback is collapsed. UI only.
- [Learning path (Lộ trình học) MVP](2026-11-05-learning-path.md): rule-based roadmap page that orders existing lessons into steps (VOCAB, GRAMMAR_TIP, SPEAKING required), binds roadmap speaking sessions to launches in the session-creation transaction, and derives today's plan and review suggestions. Done; verified end to end on the live project.
- [Admin area, phase 2](2026-11-04-admin-phase-2.md): processing jobs with audited retry, topic and vocabulary management (JSONL import with preview), and learner accounts with locking that blocks new requests and hides locked learners from the leaderboard. Done.
- [Admin actor and admin area](2026-11-04-admin.md): adds an ADMIN role with a guarded /admin area; phase 1 covers question-bank management with CSV import preview, a statistics dashboard and an audit log, phase 2 topics, vocabulary, jobs and learner locking. Phase 1 done.
- [CEFR labels](2026-11-01-cefr-labels.md): content levels are shown as CEFR ranges, AI role-play replies follow the learner's CEFR level, and vocabulary words get an AI-estimated CEFR badge; selection still uses the three levels.
- [Weekly XP leaderboard](2026-10-28-weekly-leaderboard.md): /leaderboard ranks weekly XP (Monday, Vietnam time) with a podium, the viewer's neighbourhood and an opt-out; the home page shows the viewer's rank.
- [Role-play assessment, rewards and history](2026-10-28-roleplay-assessment.md): finished role-plays get transcript-only feedback on four criteria, goal-based stars, 25 XP with daily-goal and streak credit, and appear in /history.
- [A5 role-play session](2026-10-28-a5-roleplay-session.md): the AI role-play screen moves into the shared A5 session frame with immediate turn feedback, and the turn path drops two Supabase round trips per load plus the re-download of fresh audio.
- [A5 topic icons](2026-10-28-a5-topic-icons.md): the 17 topic icons are recolored from the purple 3D set to the A5 palette and shared as one transparent WebP set by topic cards, heroes and session thumbnails.
- [A5 session frame](2026-10-28-a5-session-frame.md): the V2 and speaking sessions fill one viewport with fixed status, an inner scroll area and a pinned action bar, aligned to the A5 template.
- [Shared TTS service and cache](2026-10-27-shared-tts-cache.md): one TTS endpoint, a private Storage cache for fixed bank audio, streamed uncached AI role-play speech, and timeouts with "Thử nghe lại".
- [Vocabulary topic hub](2026-10-27-vocabulary-topic-hub.md): replaces the three-door vocabulary hub with topic cards and a topic page whose single primary action depends on word state, and removes waiting from the session flow.
- [Learner UI redesign: A5](2026-10-26-redesign-a5.md) — approved light-only warm retro redesign with skill-based navigation, vocabulary and speaking hubs, and session-safe redirects; frontend only. Previews live in [../design-preview/](../design-preview/).
- [Vocabulary Learning V2](2026-10-25-vocabulary-learning-v2.md) — incremental Learn, Pronounce, Recall, Context and Summary mode reusing existing sessions and assessment.

- [Friendly Playful UI](2026-10-07-friendly-playful-ui.md) — applies the selected visual template to existing components while preserving practice and processing behavior.
- [Pronunciation Practice MVP](2026-09-27-pronunciation-practice-mvp.md) — provider-neutral word analysis plus authenticated session and attempt persistence; API/UI follow separately.
- [Vocabulary Practice](2026-09-13-vocabulary-practice.md) — topic-based flashcard vocabulary sessions plus SkyPedia offline import pipeline.
- [Topic-based practice sessions](2026-09-12-topic-based-practice-sessions.md) — makes General sessions topic-first with configurable question counts while preserving the guest IELTS demo.
- [Auth and design system](2026-09-06-auth-and-design-system.md) — fixes the Supabase Auth registration experience and establishes reusable UI foundations.
- [Vietnamese UI copy](2026-09-06-vietnamese-ui-copy.md) — standardizes concise Vietnamese copy across learner-facing screens and API feedback.

Store medium and large change plans here using `YYYY-MM-DD-short-name.md`.

Plans should record the goal, constraints, files, verification, and implementation sequence. They may be retained after completion for historical context, but they do not override current architecture documents, source code, migrations, or architecture decisions.
