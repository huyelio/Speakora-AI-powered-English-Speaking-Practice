# Report template restructuring plan

Reference: docs/template.pdf (78 pages; contents on PDF pages 3–4).
Scope: LaTeX report only; preserve UC identifiers, figures, citations, and implemented/future boundaries.

- [x] Inspect reference contents and representative UC, ERD and sequence pages.
- [x] Reorder chapters: introduction, theory, AI design, requirements/system design, installation/testing, conclusion.
- [x] In system design separate business overview, functional requirements/UC specifications, nonfunctional requirements, class model, database design, sequence design.
- [x] Keep API and component details under architecture/implementation in chapter 5; retain operational flows with sequence design.
- [x] Match heading/caption numbering and preliminary-page order; retain A4 and previously requested omission of chapter conclusions.
- [x] Preserve all image paths and reference labels; move editorial image corrections to source comments.
- [x] Check environment nesting, braces, figure paths/labels and numbered chapter references. Render if a TeX engine is available; otherwise report that PDF output remains unverified.

Validation: static LaTeX environment, braces, labels and refs checks passed; all previous image paths preserved. No TeX compiler is installed, so the final report PDF has not been rendered. Reference pages 4, 38, 40, 54 and 60 were visually inspected.
