# 2026-12-03: phone layout

Branch `fix/practice-phone-menu`. See [[NEXT]], [[decisions]].

## Asked

- "the practice tab needs the menue worked on"; "go through the app and use the phone layout in the entire app". Then Professor Cloud's answer layout and menus, and a Service Glossary upgrade.

## Built

- `src/components/SectionMenu.tsx`: two columns on phones, one row from `sm` up. Used by Learn, Practice and Progress.
- Arcade modes, Tutor audio buttons, review scope chips, question bank pillars, confidence hub tabs and filters, flashcard, HONE, audio tour and glossary chip rows wrap instead of scrolling.
- Readiness diagnostics header wraps (it made the page scroll sideways at 320px).
- Tests: `tests/smoke/practice-menu.mjs`, `tests/smoke/phone-layout.mjs`.

## Verified

- npm run check (184 tests). practice-menu 36/36, blueprint 31/31, warroom 57/57, labs 76/76, proof 48/48 (sandbox and AI simulated, Auth Emulator).
- phone-layout 44/46: the 2 failures are Professor Cloud, fixed next. Screenshots read for Practice phone and desktop.

## Not tested

- Real phones. Signed-in screens beyond what the older suites cover. Dialogs and pop-ups are not walked by phone-layout.

## Decided by the owner

- The three requests, in [[decisions]].

## Open

- Professor Cloud PR, then Service Glossary PR.
- Noticed, not changed: the question bank header says "PostgreSQL Cloud SQL Synced" and "audited by Gemini 4" even for a guest with no database; check those claims.

## Git at the time of writing

Draft PR stacked on `feat/miss-to-proof`.
