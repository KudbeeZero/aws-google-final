// Builds the knowledge-base documents embedded into Upstash Vector (namespace "kb") from the app's
// own verified study content. Ids are stable, so re-seeding updates documents in place.
import { domainsData, initialFlashcards, trickQuestions, distractorVault } from "../data.js";
import { BLUEPRINT_CHAPTERS } from "../data/blueprintChapters.js";
import { SEED_VERIFIED_QUESTIONS } from "../data/saaAndPillarQuestions.js";
import type { KnowledgeDoc } from "./vectorMemory.js";

const MAX_DOC_CHARS = 1_500;
const clip = (s: string) => s.replace(/\s+/g, " ").trim().slice(0, MAX_DOC_CHARS);
const LETTERS = ["A", "B", "C", "D", "E"];

export function buildKnowledgeDocs(): KnowledgeDoc[] {
  const docs: KnowledgeDoc[] = [];

  for (const d of domainsData) {
    const frameworks = d.keyFrameworks.map((f) => `${f.title}: ${f.content}${f.bullets?.length ? ` ${f.bullets.join("; ")}` : ""}`).join(" ");
    docs.push({
      id: `domain:${d.id}`,
      text: clip(`CLF-C02 Domain ${d.number}: ${d.name}. ${d.overviewSummary} ${frameworks} Key services: ${d.keyServices.join(", ")}.`),
      metadata: { type: "domain", title: `Domain ${d.number}: ${d.name}`, domainId: d.id, certTrack: "CLF-C02" },
    });
  }

  for (const f of initialFlashcards) {
    docs.push({
      id: `flashcard:${f.id}`,
      text: clip(`Q: ${f.question} A: ${f.answer}${f.awsTip ? ` Tip: ${f.awsTip}` : ""}`),
      metadata: { type: "flashcard", title: f.question.slice(0, 120), domainId: f.domainId, certTrack: "CLF-C02" },
    });
  }

  for (const t of trickQuestions) {
    const correct = t.options.find((o) => o.key === t.correctAnswer);
    docs.push({
      id: `trick:${t.id}`,
      text: clip(
        `Exam scenario: ${t.scenario} Correct answer: ${correct?.text ?? t.correctAnswer}. Why: ${t.correctExplanation} Trap: ${t.trickAlert}`,
      ),
      metadata: { type: "trick-question", title: `${t.domainName} trap`, domainId: t.domainId, certTrack: "CLF-C02" },
    });
  }

  for (const v of distractorVault) {
    docs.push({
      id: `distractor:${v.id}`,
      text: clip(`${v.serviceA} vs ${v.serviceB} (${v.category}). ${v.serviceA}: ${v.serviceAUsage} ${v.serviceB}: ${v.serviceBUsage} Exam trap: ${v.keyTrap}`),
      metadata: { type: "distractor", title: v.title, certTrack: "CLF-C02" },
    });
  }

  for (const c of BLUEPRINT_CHAPTERS) {
    docs.push({
      id: `chapter:${c.id}`,
      text: clip(`${c.title}. ${c.summary} Key takeaways: ${c.keyTakeaways.join(" ")} Analogy: ${c.analogy}`),
      metadata: { type: "chapter", title: `Blueprint ${c.number}: ${c.shortTitle}`, domainId: c.domainId, pillar: c.pillarId, certTrack: "CLF-C02" },
    });
  }

  for (const q of SEED_VERIFIED_QUESTIONS) {
    docs.push({
      id: `vq:${q.externalKey || q.id}`,
      text: clip(
        `Exam scenario: ${q.scenario} Correct answer: ${LETTERS[q.correctIndex] ?? ""}) ${q.options[q.correctIndex] ?? ""}. Why: ${q.explanation} Trap: ${q.trapNote}`,
      ),
      metadata: { type: "verified-question", title: q.scenario.slice(0, 120), domainId: q.domainId, pillar: q.pillar, certTrack: q.certTrack },
    });
  }

  return docs.filter((d) => d.text.length > 20);
}
