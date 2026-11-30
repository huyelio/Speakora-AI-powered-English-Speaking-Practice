# Chapter 4 main use cases

User correction: focus on main goals and share Guest/Learner functions instead of separate trial or shortened variants.

- Consolidate 25 use cases into 13: account/authentication, profile/goals, placement, topic speaking, IELTS, vocabulary, pronunciation, conversation, results, history/activity, roadmap, learner administration, content administration.
- Guest and Learner share placement, IELTS and result use cases, content configuration and assessment criteria. Ownership and temporary guest storage remain access rules, not separate product functions.
- Remove trial_type, per-kind guest counters, guest-only catalog availability and the one-trial-per-kind constraint. Keep session expiration and request rate controls.
- Keep one overview UC and one ERD. Renumber tables and sequence captions together; reuse relevant existing images and mark necessary asset updates. Leave all other chapters unchanged.

Completed and verified: 13 matching UC tables/sequence subsections; 38 unique table dictionaries; no guest trial/reduced wording or trial-only fields in chapter 4; balanced environments and resolved references; unchanged other chapters; git diff --check clean. PDF compilation/layout remains unverified because no TeX compiler is installed.
