# App Store privacy answers (draft)

Source of truth for what the app collects: the Privacy Policy at `/privacy` (`src/services/legalPages.ts`) and
`ios/App/App/PrivacyInfo.xcprivacy`. Keep all three in sync. Re-check this file when purchases (P4) or crash reporting
ship, because they change the answers. Analytics (P5) is already reflected below.

## App Privacy ("nutrition label") in App Store Connect

**Do you or your third-party partners collect data from this app?** Yes.

**Do you use data for tracking (linking with other companies' data for ads or sharing with data brokers)?** No.

| Data type | Collected | Linked to the user | Used for tracking | Purpose |
| :--- | :---: | :---: | :---: | :--- |
| Contact info: Email address | Yes (only if signed in with Google or email) | Yes | No | App functionality |
| Contact info: Name (display name) | Yes (only if signed in) | Yes | No | App functionality |
| Identifiers: User ID (Firebase uid) | Yes (only if signed in) | Yes | No | App functionality |
| User content: Other user content (study history, tutor and interview text) | Yes (signed-in sync) | Yes | No | App functionality |
| Usage data: Product Interaction | Yes (anonymous events; can be turned off in Preferences) | No (random device ID, never joined to the account) | No | Analytics |
| Identifiers: Device ID (the random analytics ID, declared conservatively) | Yes | No | No | Analytics |
| Purchases (subscription status) | Only when Pro is enabled: Apple processes payment; we store plan and expiry per account (RevenueCat receives the Apple ID-linked purchase record). Update this row and the privacy policy before enabling Pro | Yes | No | App functionality |
| Diagnostics / crash data | No (until Crashlytics is added) | n/a | No | n/a |

Guests who never sign in keep study data on the device only.

## Third parties that receive user text
- Google (Firebase Auth, Firestore, Gemini API): sign-in, sync, AI tutor prompts.
- ElevenLabs: text sent to generate speech.
- Upstash: rate-limit counters (IP / uid), cached audio, sandbox containers for lab submissions (lab boxes are deleted after each run; mission grading and Professor Cloud's lab runs use one kept box in which each run's folder is removed afterwards), mission grading queue (attempt ID only). Live Box progress for a mission (the learner's commands and short output) is kept up to 10 minutes, readable only by that learner.
- Inception and xAI: only when Gemini is unavailable, the text of a mission and which checks passed. Never the learner's own answer.
- DeepSeek and xAI: only if Template Doctor AI help is switched on (`DOCTOR_AI=on`), the learner's template. Add this to the labels before enabling it.

## Other App Store Connect fields
- **Privacy Policy URL:** `https://<your-domain>/privacy`
- **Support URL:** `https://<your-domain>/support`
- **Account deletion:** in-app, Progress > Goals & Studio Settings > Delete account (guideline 5.1.1(v)).
- **Age rating:** answer "None" for gambling and contests (slot games are disabled, see ROADMAP D12); "Infrequent/Mild" is not needed. User-generated content: AI tutor output is generated, not shared between users. Unrestricted web access: No.
- **Export compliance:** the app uses only standard HTTPS; answer that it uses exempt encryption.

## Privacy manifest
`ios/App/App/PrivacyInfo.xcprivacy` declares: no tracking, the collected data types above (account data linked; anonymous analytics not linked), and the UserDefaults
required-reason API (CA92.1). **It must be added to the App target in Xcode** (Copy Bundle Resources); run
Product > Archive then "Generate Privacy Report" to confirm nothing else needs declaring (Capacitor's own
dependencies ship their own manifests).
