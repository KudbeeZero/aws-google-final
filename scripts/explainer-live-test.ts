// Live test of the backup mission explainers (Inception, then xAI). Sends ONE short request to each configured
// provider with the exact production prompt for a failed attempt (fixed mission data only; no learner text).
//
//   npm run explainer:live-test            # both providers, 2 small paid calls
//   npm run explainer:live-test -- xai     # one provider
//
// Prints the provider, model, latency and the explanation so a human can read it. Never prints a key.
import "dotenv/config";
import { MISSIONS } from "../src/data/missions.js";
import { extraProviders, generateWithExtraModels } from "../src/services/extraModels.js";
import { MISSION_EXPLAIN_SYSTEM, missionExplainPrompt, type MissionGrade } from "../src/services/missions.js";

async function main() {
  const only = process.argv[2] as "inception" | "xai" | undefined;
  const providers = extraProviders().filter((p) => !only || p.id === only);
  if (!providers.length) {
    console.error("No extra explainer configured (INCEPTION_API_KEY / XAI_API_KEY). Nothing tested.");
    process.exitCode = 2;
    return;
  }
  // A failed attempt: the first check passed, the rest did not.
  const mission = MISSIONS[0];
  const grade: MissionGrade = {
    missionId: mission.id,
    passed: false,
    checks: mission.checks.map((c, i) => ({ id: c.id, label: c.label, passed: i === 0 })),
  };
  const prompt = missionExplainPrompt(mission, grade);
  let failures = 0;
  for (const p of providers) {
    const started = Date.now();
    const out = await generateWithExtraModels({ system: MISSION_EXPLAIN_SYSTEM, prompt, maxTokens: 300, only: p.id });
    const ms = Date.now() - started;
    if (!out) {
      console.log(`FAIL  ${p.id} (${p.model}): no answer after ${ms} ms (see the warning above)`);
      failures++;
      continue;
    }
    const sentences = out.text.split(/[.!?](\s|$)/).filter((s) => s.trim().length > 3).length;
    const markdown = /(^|\n)\s*(#|\*\s|-\s|```)/.test(out.text) || /\*\*/.test(out.text);
    console.log(`PASS  ${out.provider} (${out.model}) answered in ${ms} ms, ${out.text.length} chars, ~${sentences} sentences${markdown ? ", HAS MARKDOWN" : ""}`);
    console.log(`      "${out.text.replace(/\s+/g, " ")}"\n`);
  }
  console.log(`Mission: ${mission.title}. Checks failed: ${grade.checks.filter((c) => !c.passed).length} of ${grade.checks.length}.`);
  process.exitCode = failures ? 1 : 0;
}

main().catch((err) => {
  console.error(err?.message || err);
  process.exitCode = 1;
});
