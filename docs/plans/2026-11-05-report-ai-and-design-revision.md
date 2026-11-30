# AI chapter and system-design revision

Goal: Strengthen chapter 3 while removing redundant UML and scenario prose in chapter 4.

1. Preserve chapters 1–2 byte-for-byte; save a pre-edit copy for scope verification.
2. Expand AI methodology: evidence contracts, prompt design, structured output and validation, pronunciation, placement, conversation, adaptive roadmap and evaluation protocol. Suggest genuine screenshots in comments; invent no results.
3. Keep a single overview use-case diagram and individual specification tables; complete UC-13/14 tables.
4. Replace repeated database inventories/relationship tables with one ERD and a column/type/constraint/description dictionary derived from checked-in SQL migrations and the question-bank snapshot. Do not infer unverified physical constraints.
5. Keep sequence diagrams per function; delete duplicated enumerated scenarios and recovery prose. Preserve diagram labels and existing image paths.
6. Verify environments, labels, references, citations, field coverage, chapter scope and whitespace. No PDF page-count claims without compiling.

Completed and verified:
- Chapters 1–2 and chapters 5 onward unchanged.
- Chapter 3 expanded from 2,214 to 4,625 whitespace tokens with AI data contracts, prompting/validation, evidence limits, internal task rubric, adaptive selection and evaluation methods.
- Four actual-evidence image suggestions added as source comments, with no fabricated outputs or page-consuming placeholders.
- Chapter 4 now has one UC overview, 14 use-case tables, one ERD placeholder, 27 data dictionaries covering all 275 columns extracted from the question-bank snapshot and ordered migrations, and 14 sequence subsections without enumerated scenarios.
- Database checks are summarized per table; snapshot-only constraints not independently verified are not invented. No live database was queried.
- Verified LaTeX environment balance, references including figure wrappers, unique labels, citation keys, dictionary coverage and git diff --check. PDF not compiled: no TeX compiler available.
