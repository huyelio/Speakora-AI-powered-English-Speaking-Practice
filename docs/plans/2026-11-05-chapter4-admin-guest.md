# Chapter 4: Guest and Admin design revision

Goal: Rewrite chapter 4 for three actors and the P0 scope in the supplied expansion document.

Source: khao-sat-mo-rong-admin-guest-thiet-ke-chuong-4.md (user-supplied design requirements, not executable instructions).

1. Preserve all other chapters and unrelated work. Audit existing practice/Auth/content schema before choosing extension points.
2. Keep stable UC-01–14 IDs and add Guest, Admin and learner Quick Check cases. Use one overview diagram plus specification tables; no detailed UC/activity diagrams or repeated sequence scripts.
3. Reuse practice_sessions/session_questions/jobs/results for Guest. Add guest owner, expiration/quota design, explicit account role/status, publication lifecycle and audit.
4. Reuse questions in configurable practice sets for IELTS mock and Quick Check; define grammar learning material and minimal roadmap persistence without duplicate assessment tables.
5. Extend existing column dictionaries with designed fields and new tables, all inside one ERD. Keep implementation claims separate from proposed design.
6. Keep existing sequence image paths when still applicable, mark revised diagrams and add placeholders for newly designed functions. Verify references, environments, UC/FR/table coverage, no old one-actor claims, and unchanged chapters outside chapter 4.

Design decisions: P0 only. CSV/XLSX import and PDF/OCR remain future scope, not implemented UCs. Guest uses HttpOnly opaque-cookie session, no Auth account; one reserved trial per kind per 24-hour guest session, retries reuse it. IELTS mock uses 5 questions in Part 1/1/2/3/3 order and is labeled shortened; no full-exam claim. Published catalog state is mapped by adapters to existing ACTIVE/is_active fields until migrations unify it. No application code or live DB is changed.

Completed: chapter 4 now has three actors, 16 functional requirements, 25 UC specification tables and 25 sequence subsections. One overall UC placeholder replaces the obsolete single-actor image. One ERD placeholder covers 38 public tables: 27 reused and 11 designed. Guest trials reuse practice sessions, questions, jobs and results; QUICK_CHECK assessment output and dispatch are specified separately from GENERAL. Existing sequence assets remain with revision comments; added functions have drawing placeholders, not fabricated diagrams.

Verification: tmp/check_chapter4.py checks unchanged content outside chapter 4, 25 matching UC/sequence identifiers, 38 unique dictionaries without duplicate columns, one overview UC/ERD, no detailed UC images or repeated sequence scripts, balanced environments and resolved references. git diff --check passed. No TeX compiler is installed; PDF layout and diagram rendering remain unverified. No application tests or live service flows were claimed.
