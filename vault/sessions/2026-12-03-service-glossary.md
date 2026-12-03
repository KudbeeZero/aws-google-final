# 2026-12-03: service glossary

Branch `feat/service-glossary`. See [[NEXT]], [[decisions]].

## Asked

- "the service glossary under the learn tab need's an upgrade too".

## Built

- `src/data/glossary.ts` (38 services, 8 categories) and `ServiceGlossary.tsx`: search, category buttons, collapsed cards, comparisons, lab links, "Test me" (no XP).
- The glossary leads the Learn page; the 3-question quick check sits below it and now follows the theme.

## Verified

- npm run check (195 tests). glossary 48/48, phone-layout 46/46 (Auth Emulator). Screenshots read.

## Not tested

- The entries were written from knowledge, not checked line by line against current AWS documentation. Real phones. The Today-screen copy of the quick check beyond the layout walk.

## Decided by the owner

- Nothing new.

## Open

- Merge decisions for the stack. An expert or documentation pass over the glossary text.

## Git at the time of writing

Draft PR stacked on #31.
