# 2026-12-03: professor layout

Branch `feat/professor-layout`. See [[NEXT]], [[decisions]].

## Asked

- "this is the layout in professor cloud it need's to be corrected also the menues needs upgrade make this the best app" (with a pasted reply).
- Mid-turn: dark mode "does not work" on the exam simulator's "Deep Analysis Vault Locked" panel.

## Built

- `src/lib/professorAnswer.ts` and `ProfessorReply.tsx`: blocks for trade-off, exam trap and concept check; one button per choice; saved chats re-read.
- Phone menus: five teaching styles in a row, chat controls in a labelled menu, study tools move into that menu during a chat, follow-ups in one row, floating agent button hidden in the tutor on phones.
- Socratic prompt asks for markdown headings and one choice per line.
- Analysis panel follows the theme; pop-ups stay quiet after submitting.

## Verified

- npm run check (190 tests). professor 54/54, vault-theme 24/24, phone-layout 46/46, practice-menu 36/36, blueprint 31/31, proof 48/48, warroom 57/57; labs 76/76 before the panel change. Tutor reply and sandbox simulated. Screenshots read.

## Not tested

- A live model reply with the new headings prompt (needs a yes). Real phones. Voice playback.

## Decided by the owner

- Nothing new beyond the requests in [[decisions]].

## Open

- Service Glossary draft next.
- The exam simulator's metrics box says "Saved to Cloud/Local" for guests too; check that claim.

## Git at the time of writing

Draft PR stacked on #30.
