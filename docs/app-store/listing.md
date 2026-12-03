# App Store listing draft (v1)

Status: **draft for the owner to edit and paste into App Store Connect.** Nothing here has been submitted. Character limits are
Apple's current field limits; `npm run store:shots` produces the screenshots (see the end). Privacy answers live in
[privacy-labels.md](privacy-labels.md).

## Decisions the owner must make first

1. **Trademark risk (guideline 5.2).** "AWS", "Amazon Web Services" and "AWS Certified Cloud Practitioner" are Amazon trademarks.
   Descriptive, accurate mentions in the description with a clear non-affiliation line are common for exam-prep apps, but Apple can
   reject names, subtitles or keywords that use someone else's mark without permission. This draft is **conservative**: the app name,
   subtitle and keyword field avoid the marks; only the description names the exam, with the disclaimer. If you want "AWS" in the name
   or keywords anyway, accept that it may cost a review round trip.
2. **Pricing for v1.** Pro is built but switched off, so v1 can ship **free with no in-app purchases**. If you turn Pro on, the
   privacy labels, privacy policy and this listing must change first.
3. **Support email and operator name** (set `SUPPORT_EMAIL`, `LEGAL_ENTITY_NAME`; the URLs below only work once deployed).

## Fields

| Field | Limit | Draft |
| :--- | :---: | :--- |
| App name | 30 | CloudMaster |
| Subtitle | 30 | Cloud exam prep, played daily |
| Promotional text | 170 | A 5-minute Daily Run, an AI tutor that explains your mistakes and an honest pass forecast. Study for the Cloud Practitioner exam the way you play a game. |
| Keywords (comma separated, no spaces) | 100 | cloud,certification,exam,practice,flashcards,quiz,study,tutor,cloud practitioner,CLF-C02,IT,learn |
| Category | | Primary: Education. Secondary: Reference |
| Privacy Policy URL | | https://YOUR-DOMAIN/privacy |
| Support URL | | https://YOUR-DOMAIN/support |
| Marketing URL | | optional |
| Copyright | | 2026 YOUR NAME OR COMPANY |

### Description (max 4000)

```
Pass the AWS Certified Cloud Practitioner exam (CLF-C02) by studying a little every day, and know honestly how ready you are.

DAILY RUN
Ten quick questions in about five minutes. Chain correct answers to build a combo, fill your XP bar and earn stars. Questions you got wrong come back sooner, because that is how memory works.

AN AI TUTOR THAT EXPLAINS WHY
Ask Professor Cloud anything. Answers are grounded in the app's own study notes and cite them, and the tutor knows which topics you keep missing. Listen to lessons as audio on your commute.

TRAP QUESTIONS AND FLASHCARDS
Exam-style scenario questions that teach you to spot the wrong-but-tempting answers, plus spaced-repetition flashcards for the core services, security, pricing and support plans.

AN HONEST PASS FORECAST
No made-up scores. Your projected score and pass odds stay locked until you have answered enough questions to mean something, then they update as you study. Reset everything any time.

HANDS-ON SANDBOX LABS
Practice real S3 commands, lint an IAM policy for over-permissive access and check a CloudFormation template, each in a throwaway, isolated sandbox.

PRIVATE BY DESIGN
Study as a guest with nothing leaving your device, or sign in to back up your progress. Delete your account and all your data inside the app at any time. No ads, no tracking across other apps.

CloudMaster is an independent study aid. It is not affiliated with, endorsed by or sponsored by Amazon Web Services, Inc. AWS and AWS Certified Cloud Practitioner are trademarks of Amazon.com, Inc. or its affiliates. Questions are original practice material, not real exam questions. Using the app does not guarantee a passing result.
```

### What's new (v1.0)

```
Welcome to CloudMaster: Daily Run, an AI tutor, flashcards, trap questions and sandbox labs for Cloud Practitioner exam prep.
```

## Age rating questionnaire (answer in App Store Connect)

| Question | Answer | Why |
| :--- | :---: | :--- |
| Cartoon or fantasy violence, realistic violence, sexual content, nudity, profanity, horror, drugs, alcohol, tobacco | None | Study content only |
| Gambling and contests | None | The slot games are disabled in store builds (`VITE_ENABLE_SLOT_GAMES` off, ROADMAP D12); Reward Chests have fixed, visible contents and no real-money link. **Keep it that way: do not build a store release with the slot flag on.** |
| Unrestricted web access | No | In-app links open the legal pages only |
| User-generated content shared between users | No | The leaderboard shows display name, photo and streak only |
| Medical or wellness | No | |
| Expected rating | 4+ | |

## App Review notes (paste into the review notes field)

```
CloudMaster is a study app for the AWS Certified Cloud Practitioner exam. It is independent of Amazon (see the disclaimer in the
description and in Preferences).

No sign-in is required: tap through as a guest. Daily Run, flashcards, trap questions, the tutor and the readiness screens all work
as a guest. To test sign-in and account deletion, sign in with Google (or create an email account) and use Progress > Goals & Studio
Settings > Delete account (type DELETE to confirm).

[If you provide a demo account for the reviewer, add its email and password here. Create it fresh in Firebase and delete it after review.]

The AI tutor uses Google's Gemini API; text typed to the tutor is sent to Google to produce answers. Audio lessons use ElevenLabs
text-to-speech. Neither is shown to other users.

There are no in-app purchases in this version and the app contains no gambling mechanics. Sandbox Labs run user-supplied text in a
isolated server-side container. Lab containers are deleted after each run; missions and Professor Cloud's lab runs use one
kept container, where each run's folder is removed afterwards.
```

## Screenshots

Run `npm run store:shots` (instructions at the top of `scripts/store-shots.mjs`). It writes 7 screens in light and dark at 1290 x 2796
px (the 6.7-inch iPhone slot) to `store-assets/screenshots/`. Suggested upload order: 02 Daily Run question, 04 finish, 01 Today,
05 Confidence Hub, 07 Tutor, 06 Sandbox Labs (use light or dark consistently, not both, within one device size). The learner shown
is seeded demo progress; do not retouch the images (Apple requires screenshots of the real app). Still needed on a Mac or
Apple-supplied sizes: 6.5-inch and 5.5-inch iPhone sets if Apple asks for them, an iPad set if iPad is enabled, and a 15 to 30
second App Preview video.

## Before pressing Submit

- [ ] Backend deployed and `/privacy`, `/support` reachable at the URLs above ([deploy-cloud-run.md](../deploy-cloud-run.md))
- [ ] Legal text reviewed; `SUPPORT_EMAIL` and `LEGAL_ENTITY_NAME` set
- [ ] `docs/content-review.md` fact-checked by an AWS-certified reviewer
- [ ] Sign in with Apple added (required because Google sign-in is offered, guideline 4.8)
- [ ] Privacy manifest added to the Xcode target and the privacy report checked
- [ ] Real-device test of haptics, audio and sign-in; TestFlight beta with real learners
- [ ] Exposed API keys rotated
