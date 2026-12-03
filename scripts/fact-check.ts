/**
 * Checks flagged study items against current AWS documentation using DeepSeek's web search.
 *   npm run content:factcheck -- --limit 5          first 5 flagged items (default)
 *   npm run content:factcheck -- --ids fc-1,q-3     specific items
 *   npm run content:factcheck -- --all              every flagged item (billable: ask first)
 *   --max-usd 1        stop once the DeepSeek balance has dropped this much (default 1)
 *   --max-tokens N     stop after this many tokens (default 1200000)
 * Writes docs/fact-check-report.md. Needs DEEPSEEK_API_KEY. Only public study content is sent; no learner data.
 */
import "dotenv/config";
import { execSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { buildPrompt, judge, renderReport, type FactCheckResult, type ReviewItem } from "../src/services/factCheck.js";

const arg = (name: string) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const MODEL = process.env.FACT_CHECK_MODEL || "deepseek-flash";
const key = (process.env.DEEPSEEK_API_KEY || "").trim();
if (!key) {
  console.error("DEEPSEEK_API_KEY is not set.");
  process.exit(1);
}

const dir = mkdtempSync(path.join(tmpdir(), "cm-factcheck-"));
const listFile = path.join(dir, "review.json");
execSync(`npx tsx scripts/content-audit.ts --json "${listFile}"`, { stdio: "ignore" });
let items: ReviewItem[] = JSON.parse(readFileSync(listFile, "utf8"));
rmSync(dir, { recursive: true, force: true });

const ids = arg("--ids")?.split(",");
if (ids) items = items.filter((i) => ids.includes(i.id));
else if (!process.argv.includes("--all")) items = items.slice(0, Math.max(1, Number(arg("--limit")) || 5));

let searches = 0;
let tokens = 0;

// Spend cap read from the account balance, with a token ceiling as a backstop.
const MAX_SPEND = Number(arg("--max-usd")) || 1;
const MAX_TOKENS = Number(arg("--max-tokens")) || 1_200_000;
async function balance(): Promise<{ amount: number; currency: string } | null> {
  try {
    const res = await fetch("https://api.deepseek.com/user/balance", { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(20_000) });
    const info = ((await res.json()) as any)?.balance_infos?.[0];
    return info ? { amount: Number(info.total_balance), currency: String(info.currency) } : null;
  } catch {
    return null;
  }
}
const startBalance = await balance();
let spent = 0;
let skipped = 0;
if (!startBalance && process.argv.includes("--all")) {
  console.error("Cannot read the account balance, so the spend cap cannot be enforced. Not running --all.");
  process.exit(1);
}
async function check(item: ReviewItem): Promise<FactCheckResult> {
  const response = await fetch("https://api.deepseek.com/anthropic/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "Content-Type": "application/json" },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 1500,
      messages: [{ role: "user", content: buildPrompt(item) }],
      tools: [{ type: "web_search_20250305", name: "web_search", max_uses: 3 }],
    }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const body: any = await response.json();
  const blocks: any[] = body.content || [];
  const urls = blocks.filter((b) => b.type === "web_search_tool_result" && Array.isArray(b.content)).flatMap((b) => b.content.map((r: any) => r.url));
  const reply = blocks.filter((b) => b.type === "text").map((b) => b.text).join("\n");
  searches += body.usage?.server_tool_use?.web_search_requests || 0;
  tokens += (body.usage?.input_tokens || 0) + (body.usage?.output_tokens || 0);
  return judge(item, reply, urls);
}

const results: FactCheckResult[] = [];
console.log(`Checking ${items.length} item(s) with ${MODEL}...`);
for (const [index, item] of items.entries()) {
  const now = startBalance ? await balance() : null;
  if (now && startBalance) spent = Math.max(spent, startBalance.amount - now.amount);
  if (spent >= MAX_SPEND || tokens >= MAX_TOKENS || (startBalance && !now)) {
    skipped = items.length - index;
    console.log(`Stopping at the cap (spent ${spent.toFixed(2)}, ${tokens} tokens). ${skipped} item(s) not checked.`);
    break;
  }
  try {
    const r = await check(item);
    results.push(r);
    console.log(`  ${r.verdict.padEnd(9)} ${item.source} ${item.id} (${r.sources.length} official page(s))`);
  } catch (err: any) {
    results.push({ id: item.id, source: item.source, verdict: "unclear", issue: "", suggestion: "", sources: [], note: `request failed: ${err?.message || err}` });
    console.log(`  failed    ${item.source} ${item.id}: ${err?.message || err}`);
  }
}
const endBalance = startBalance ? await balance() : null;
if (endBalance && startBalance) spent = Math.max(spent, startBalance.amount - endBalance.amount);
const spend = startBalance ? `about ${spent.toFixed(2)} ${startBalance.currency} (cap ${MAX_SPEND})` : undefined;
writeFileSync("docs/fact-check-report.md", renderReport(results, { date: new Date().toISOString().slice(0, 10), model: MODEL, searches, tokens, spend, skipped }));
if (spend) console.log(`Spend: ${spend}`);
console.log(`\nWrote docs/fact-check-report.md (${searches} searches, ${tokens} tokens). A human must verify before changing content.`);
