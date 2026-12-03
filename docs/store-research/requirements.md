# Store requirements research: Google Play first, then Microsoft Store

Researched 2026-12-02. Search results, not a legal review. **Rows marked "third party" were not confirmed on an official page.** Re-check in Play Console and Partner Center before acting.

## Google Play

| Requirement | What it says | Confidence | Where we stand |
| :--- | :--- | :--- | :--- |
| Target API level | From 2026-08-31, new apps and updates must target Android 16 (API 36) or higher | Official help page ([source](https://support.google.com/googleplay/android-developer/answer/11926878)) | No Android project yet. Build it at API 36 |
| Closed test for new personal accounts | Personal accounts created after 2023-11-13 need a closed test with at least 12 testers opted in for 14 consecutive days before production access | Official help page ([source](https://support.google.com/googleplay/android-developer/answer/14151465)) | **Longest lead time. Recruit testers early.** Organisation accounts are reported exempt (third party) |
| Account deletion | Apps with accounts must disclose deletion and give a **web link** to request it without returning to the app; answer the deletion questions in Data safety | Official help page ([source](https://support.google.com/googleplay/android-developer/answer/13327111)) | In-app deletion exists. **A public web deletion page is missing** |
| Data safety form | Must match what the app really collects | Official (same page) | Draft from `docs/app-store/privacy-labels.md` and `src/services/legalPages.ts`; add Gemini, ElevenLabs, Upstash, Firebase |
| Payments | Digital goods and subscriptions sold in the app generally need Play Billing; some regions are gaining alternatives with different fees | Third party summaries ([source](https://www.androidauthority.com/google-play-billing-changes-3681025/)) | Keep Pro off for the first release |
| Google sign-in inside a WebView | Google blocks OAuth in embedded WebViews (`disallowed_useragent`) | Official announcement ([source](https://developers.googleblog.com/upcoming-security-changes-to-googles-oauth-20-authorization-endpoint-in-embedded-webviews/)) | A plain Capacitor wrapper would break sign-in without a native plugin |

## Packaging recommendation for Android

**Start with a Trusted Web Activity (Bubblewrap).** It runs the existing PWA in Chrome, so Google sign-in should not hit the WebView block, and there is one codebase to ship. That sign-in claim is reasoning, **not confirmed by any source or test**: verify it with a test build first.

Move to Capacitor Android only if native features matter more than the extra work (native Google sign-in plugin, separate builds).

**Prerequisites, in order**
1. A deployed backend on the same HTTPS origin as the web app. The web front end builds on Cloudflare Pages, but the API and database are not hosted.
2. A complete PWA: manifest `id`, `scope`, screenshots, offline fallback page.
3. `/.well-known/assetlinks.json` with the signing certificate fingerprint.
4. A public account-deletion page.
5. A signing key **you create and keep outside the repository** (password manager plus an offline copy; enrol in Play App Signing).
6. Play developer account, then the 12-tester closed test.

Not researched: how Play Billing works inside a TWA, content rating questionnaire answers, families policy, store listing asset sizes.

## Microsoft Store

| Requirement | What it says | Confidence |
| :--- | :--- | :--- |
| Packaging | PWABuilder generates the Store package; the app needs HTTPS, a manifest and a service worker | Official ([source](https://learn.microsoft.com/microsoft-edge/progressive-web-apps-chromium/how-to/microsoft-store)) |
| Signing | Store submissions need no CA code-signing certificate | Official (same page) |
| Testing | Run the Windows App Certification Kit before submitting | Official (same page) |
| Developer account | Individual registration is free through the new onboarding flow in some markets; other routes may still charge; company accounts pay about 99 USD once | Official pages disagree with some user reports ([source](https://blogs.windows.com/windowsdeveloper/2025/09/10/free-developer-registration-for-individual-developers-on-microsoft-store/)) |

Not researched: privacy policy and age rating (IARC) rules for listings, MSIX behaviour of Google sign-in, keyboard and window-resize certification points.

## Decision needed

Approve the Trusted Web Activity route (or choose Capacitor). Nothing is built, uploaded or submitted until then.
