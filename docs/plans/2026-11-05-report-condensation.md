# Chapters 1–3 condensation plan

Goal: Shorten the thesis without changing typography or inventing experimental evidence.

Scope: docs/bao-cao-tot-nghiep.tex; preserve unrelated working-tree changes.

1. Compare both supplied PDF reports: contents, chapter lengths, figure lists and representative pages.
2. Condense chapter 1 to motivation, objective, scope and solution; chapter 2 to concepts actually used.
3. Rewrite chapter 3 around AI inputs/outputs, assessment, learner information, daily roadmap and targeted review. Apply the agreed path–step–content model.
4. Remove UML figures from chapters 1–3; retain one learner-model class diagram in chapter 4's class section. Avoid duplicating architecture/worker diagrams already specified there. Do not invent screenshots or measurements.
5. Check LaTeX environment balance, references, citations and diff whitespace. Record source-size reduction; do not claim a PDF page count without compilation.

Reference findings (PDF page / printed page):
- docs/template.pdf: 78 PDF pages. Contents: chapter 1 pp.1–3, chapter 2 pp.4–11, chapter 3 pp.12–27, chapter 4 pp.28–61. Chapter 3 includes a pipeline illustration (PDF p.22 / printed p.13), model/configuration screenshots and measurements (PDF pp.29–34 / printed pp.20–25).
- Nguyen Ngoc Long report: 153 PDF pages. Contents: chapter 1 pp.15–17, chapter 2 pp.18–25, chapter 3 pp.26–36, chapter 4 pp.37–103. Model comparison and configuration/result screenshots appear at PDF pp.28,31,33; UML starts in chapter 4.
- These are structural references, not university page-limit requirements. No experimental results or screenshots are copied into Speakora.

Completed:
- Chapters 1–3 reduced from 11,553 to 4,118 whitespace-delimited tokens (64.4%; Vietnamese syllables are not linguistic word counts).
- Seven figures/placeholders removed from chapters 1–3; the existing learner class image appears once in chapter 4. Remaining diagram instructions already cover component, processing and domain design.
- Roadmap prose updated to the agreed personal path → ordered learning-day steps → reusable content model.
- Verified balanced LaTeX environments, resolved references (including wrapper macros), bibliography keys, unique literal labels and git diff --check.
- No TeX compiler is installed. Final PDF layout and page count require Overleaf compilation. Chapter 4 sequence enumerations remain a separate opportunity for shortening.
