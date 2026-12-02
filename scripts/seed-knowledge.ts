// Seeds (or refreshes) the Upstash Vector knowledge base from the app's verified study content.
// Usage: npm run kb:seed      (ids are stable, so re-running updates documents in place)
import "dotenv/config";
import { buildKnowledgeDocs } from "../src/services/knowledgeBase.js";
import { isVectorConfigured, upsertKnowledge, searchKnowledge, vectorInfo, KB_NAMESPACE } from "../src/services/vectorMemory.js";

if (!isVectorConfigured()) {
  console.error("UPSTASH_VECTOR_REST_URL / UPSTASH_VECTOR_REST_TOKEN are not set");
  process.exit(1);
}

const docs = buildKnowledgeDocs();
const byType = docs.reduce<Record<string, number>>((acc, d) => ((acc[d.metadata.type] = (acc[d.metadata.type] || 0) + 1), acc), {});
console.log(`Upserting ${docs.length} documents into namespace "${KB_NAMESPACE}":`, byType);
await upsertKnowledge(docs);

// Embedding is asynchronous on Upstash's side; give it a moment before the sanity query.
await new Promise((r) => setTimeout(r, 3000));
const info = await vectorInfo();
console.log(`Index now holds ${info?.namespaces?.[KB_NAMESPACE]?.vectorCount ?? "?"} vectors in "${KB_NAMESPACE}"`);
const hits = await searchKnowledge("Who patches the guest operating system on EC2?", 3, 0);
console.log("Sanity query:", hits.map((h) => `${h.score} ${h.title}`));
