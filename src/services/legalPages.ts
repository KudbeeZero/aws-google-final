// Privacy policy, terms and support pages (App Store guidelines 5.1.1, 5.1.2). Rendered as plain HTML
// by the Express server so they work in a browser, in the native shell's "open link" and as the URLs
// entered in App Store Connect. The text is a draft: the owner must review it (it is not legal advice).

export type LegalKind = "privacy" | "terms" | "support";

export interface LegalConfig {
  supportEmail: string; // SUPPORT_EMAIL
  entity: string; // LEGAL_ENTITY_NAME
}

export const UPDATED = "3 December 2026";

export const AWS_DISCLAIMER =
  "CloudMaster is an independent study aid. It is not affiliated with, endorsed by or sponsored by Amazon Web Services, Inc. " +
  "AWS, AWS Certified Cloud Practitioner and related names are trademarks of Amazon.com, Inc. or its affiliates. " +
  "Practice questions and explanations are original study material, not real exam questions.";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const layout = (title: string, body: string) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · CloudMaster</title>
<style>
  :root { color-scheme: light dark; --bg:#fff; --fg:#0f172a; --muted:#475569; --line:#e2e8f0; --accent:#b45309; }
  @media (prefers-color-scheme: dark) { :root { --bg:#020617; --fg:#e2e8f0; --muted:#94a3b8; --line:#1e293b; --accent:#fbbf24; } }
  body { margin:0; background:var(--bg); color:var(--fg); font:16px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif; }
  main { max-width:720px; margin:0 auto; padding:24px 16px 64px; }
  h1 { font-size:1.9rem; line-height:1.2; margin:.2em 0 .1em; }
  h2 { font-size:1.15rem; margin:1.8em 0 .4em; }
  p, li { color:var(--fg); } .muted { color:var(--muted); font-size:.9rem; }
  a { color:var(--accent); } ul { padding-left:1.2em; }
  nav { display:flex; gap:16px; flex-wrap:wrap; padding:12px 0; border-bottom:1px solid var(--line); font-size:.95rem; }
  .note { border:1px solid var(--line); border-radius:12px; padding:12px 14px; margin:1.2em 0; font-size:.92rem; color:var(--muted); }
  footer { margin-top:3em; padding-top:1em; border-top:1px solid var(--line); }
</style>
</head>
<body><main>
<nav><a href="/">CloudMaster</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="/support">Support</a></nav>
${body}
<footer class="muted">${esc(AWS_DISCLAIMER)}</footer>
</main></body></html>`;

const contact = (c: LegalConfig) => (c.supportEmail ? `<a href="mailto:${esc(c.supportEmail)}">${esc(c.supportEmail)}</a>` : "<strong>[support email not configured yet]</strong>");

function privacy(c: LegalConfig): string {
  return layout(
    "Privacy Policy",
    `<h1>Privacy Policy</h1>
<p class="muted">Last updated ${UPDATED}. Operated by ${esc(c.entity)}.</p>
<p>CloudMaster helps you study for the AWS Certified Cloud Practitioner exam. This page explains what we collect, why, who processes it, and how to delete it. We do not sell your data and we show no ads.</p>

<h2>What we collect</h2>
<ul>
  <li><strong>Sign-in:</strong> if you sign in, Firebase Authentication (Google) gives us your account ID, and, depending on how you sign in, your email address, display name and profile photo. You can also study as an anonymous guest with no account.</li>
  <li><strong>Study data:</strong> flashcard and quiz history, study minutes and goals, readiness and confidence snapshots, review schedules, and tutor and mock-interview history. Guests keep this on their own device only; signed-in learners also sync it to our database (PostgreSQL) and Google Cloud Firestore.</li>
  <li><strong>Leaderboard:</strong> if you appear on the leaderboard, your display name, photo and study streak are visible to other learners. Email addresses are never shown.</li>
  <li><strong>Technical data:</strong> your IP address and account ID are used for rate limiting and fair-use quotas, held briefly in Upstash Redis.</li>
  <li><strong>Anonymous usage statistics:</strong> counts of events such as opening the app, viewing a screen, answering the first question or finishing a Daily Run, stored with a random device ID. The ID is not derived from and not linked to your account, email or answers, and no questions, answers or other free text are included. You can turn this off in Preferences (Share anonymous usage statistics); turning it off stops collection and resets the ID, and your browser's Do Not Track setting is honoured.</li>
  <li><strong>Optional wallet address:</strong> if you link an Algorand wallet, the public address is stored on your device and used for bounty claim receipts. Nothing is sent on-chain.</li>
</ul>

<h2>How we use it</h2>
<ul>
  <li>To run the app: save and restore your progress, compute your readiness, run the leaderboard.</li>
  <li>To power AI features: the questions you type to the tutor, and the study context needed to answer them, are sent to Google's Gemini API. Text we turn into audio is sent to ElevenLabs. These providers process it under their own terms and privacy policies.</li>
  <li>To run sandbox labs: what you submit (a template, a policy or lab commands) is written to a network-isolated container (Upstash Box). The labs you start yourself, including Template Doctor, use a temporary container that is deleted after the run. Professor Cloud Missions and Professor Cloud's own lab runs use one container that we keep and reuse, or a temporary one when it is busy or unavailable. In the kept container each run gets its own folder, which we delete after the run; if that deletion fails, the files can stay in that container until a later cleanup.</li>
  <li>In the War Room, only when you press <em>Send to Google Gemini</em>: the text shown on screen (a pillar name, your counts of correct answers and cleared labs, and the names of topics you missed) is sent to Google's Gemini API. A question you type to an agent is sent the same way. Answers may be cached on our server by the content of the request.</li>
  <li>Optional AI help in Template Doctor, only where it is switched on and only when you press <em>Fix it with AI</em> or <em>Get a hint</em>: the template you pasted and the check results are sent to DeepSeek, a provider based in China (your template may be processed there), or to xAI. Do not include secrets or personal data. We do not store the template or the answer; we keep a daily count of your requests.</li>
  <li>To grade Professor Cloud Missions: your answer is held in our database until it is graded, then cleared (if grading is interrupted, it can stay there longer); we keep the results of the checks. So you can watch a mission run live, the sandbox's progress (including your commands and short pieces of their output) is kept for up to 10 minutes, visible only to you, and then deleted. Grading may be queued through Upstash QStash, which receives only an attempt ID. If a mission does not pass, the mission text and which checks passed (never your answer) are sent to Google Gemini to write an explanation, or to Inception or xAI if Gemini is unavailable.</li>
  <li>To prevent abuse and keep costs bounded (rate limits and daily quotas).</li>
</ul>
<p>We use no advertising trackers and we do not track you across other companies' apps or websites.</p>

<h2>Who processes data for us</h2>
<ul>
  <li>Google Firebase and Google Cloud (sign-in, Firestore, hosting)</li>
  <li>Google Gemini (AI tutor answers)</li>
  <li>ElevenLabs (text-to-speech)</li>
  <li>Inception and xAI (backup explanations of mission check results)</li>
  <li>DeepSeek (China) and xAI (optional AI help in Template Doctor)</li>
  <li>Upstash (rate limits, cached audio, search index of our own study notes, sandbox containers, job queue)</li>
</ul>

<h2>Retention and deletion</h2>
<p>We keep your data until you delete it. <strong>You can delete your account and all associated data inside the app:</strong> Progress, then Goals &amp; Studio Settings, then Delete account. This removes your sign-in, study progress, readiness history, tutor and interview history, synced data and leaderboard entry. You can also email ${contact(c)} and we will delete it for you. Data kept only on your device is removed by clearing the app's data or uninstalling.</p>

<h2>Your choices and rights</h2>
<p>You can use the app as a guest, reset your progress at any time, delete your account, and request a copy of your data by emailing ${contact(c)}. Depending on where you live you may have additional rights (for example access, correction and objection under GDPR or CCPA); contact us to exercise them.</p>

<h2>Children</h2>
<p>CloudMaster is not directed at children under 13 and we do not knowingly collect their personal data.</p>

<h2>Security</h2>
<p>Data is encrypted in transit. Access to your synced data is limited to your own signed-in account. No system is perfectly secure; please use a strong password.</p>

<h2>Changes and contact</h2>
<p>If this policy changes materially we will update the date above and, where required, tell you in the app. Questions: ${contact(c)}.</p>
<div class="note">${esc(AWS_DISCLAIMER)}</div>`
  );
}

function terms(c: LegalConfig): string {
  return layout(
    "Terms of Use",
    `<h1>Terms of Use</h1>
<p class="muted">Last updated ${UPDATED}. Operated by ${esc(c.entity)}.</p>
<p>By using CloudMaster you agree to these terms.</p>

<h2>What CloudMaster is</h2>
<p>An independent study aid for the AWS Certified Cloud Practitioner exam. It does not guarantee that you will pass any exam. Readiness scores and pass forecasts are estimates based on your own activity and are shown only once there is enough evidence.</p>
<div class="note">${esc(AWS_DISCLAIMER)}</div>

<h2>Your account</h2>
<p>You are responsible for your account and for keeping your sign-in secure. You may delete your account at any time from inside the app.</p>

<h2>Acceptable use</h2>
<ul>
  <li>Do not abuse, overload or attempt to bypass limits or security of the service.</li>
  <li>Do not submit unlawful content, malware or other people's private data to the AI tutor or sandbox labs.</li>
  <li>Do not scrape, resell or redistribute the study content.</li>
</ul>

<h2>AI features</h2>
<p>The tutor and other AI features can make mistakes. Always check important facts against the official AWS documentation before relying on them.</p>

<h2>Subscriptions (when offered)</h2>
<p>Some features may be offered as an auto-renewing subscription purchased through your Apple ID. Payment is charged to your Apple ID account at confirmation; it renews automatically unless cancelled at least 24 hours before the end of the current period; you can manage or cancel it in your Apple ID account settings. Prices are shown in the app before you buy. Free features remain available without a subscription. <strong>Deleting your CloudMaster account does not cancel an Apple subscription</strong>: cancel it in your Apple ID account settings first.</p>

<h2>Availability and changes</h2>
<p>The service is provided "as is" and may change, be interrupted or be discontinued. We may update these terms; continued use means you accept the update.</p>

<h2>Liability</h2>
<p>To the extent permitted by law, ${esc(c.entity)} is not liable for indirect or consequential loss, or for exam results. Nothing here limits rights you have under law that cannot be limited.</p>

<h2>Contact</h2>
<p>${contact(c)}. See also the <a href="/privacy">Privacy Policy</a>.</p>`
  );
}

function support(c: LegalConfig): string {
  return layout(
    "Support",
    `<h1>Support</h1>
<p>Need help with CloudMaster? Email ${contact(c)}.</p>

<h2>Common questions</h2>
<ul>
  <li><strong>How do I delete my account and data?</strong> In the app: Progress, Goals &amp; Studio Settings, Delete account. Or email us.</li>
  <li><strong>How do I reset my progress?</strong> Use "Reset All Progress" in the Cloud Sync &amp; Backups area. It asks for confirmation.</li>
  <li><strong>My progress is missing.</strong> Sign in with the same account you used before. Guest progress lives only on the device and browser where you studied.</li>
  <li><strong>Is this an official AWS product?</strong> No. See the disclaimer below.</li>
</ul>
<p>See the <a href="/privacy">Privacy Policy</a> and <a href="/terms">Terms of Use</a>.</p>
<div class="note">${esc(AWS_DISCLAIMER)}</div>`
  );
}

export function renderLegalPage(kind: LegalKind, config: LegalConfig): string {
  return kind === "privacy" ? privacy(config) : kind === "terms" ? terms(config) : support(config);
}
