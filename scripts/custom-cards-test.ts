/**
 * Offline self-test for custom flashcard ownership (src/services/customCards.ts, fsrsService, progressReset).
 * Run: npm run cards:test
 */
const store = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
  key: (i: number) => [...store.keys()][i] ?? null,
  get length() {
    return store.size;
  },
};
(globalThis as any).window = { dispatchEvent: () => true };
// Object.keys(localStorage) is used by clearLocalProgress: make the shim enumerable like the real one.
const ls = (globalThis as any).localStorage;
Object.defineProperty(ls, "__keys", { enumerable: false, value: () => [...store.keys()] });
const realKeys = Object.keys;
Object.keys = ((o: any) => (o === ls ? [...store.keys()] : realKeys(o))) as typeof Object.keys;

const { sanitizeCustomFlashcards, parseCustomFlashcards, visibleCards, withoutAccountCards, accountCards, mergeForSignIn, MAX_CUSTOM_CARDS } = await import("../src/services/customCards.js");
const { mintCustomFlashcardRecord, loadCustomFlashcards, setCustomCardOwner, applySignInCustomCards, loadAccountCustomFlashcards, CUSTOM_FLASHCARDS_KEY } = await import("../src/services/fsrsService.js");
const { clearLocalProgress } = await import("../src/services/progressReset.js");

let failed = 0;
const expect = (name: string, ok: boolean) => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}`);
  if (!ok) failed++;
};
const card = (id: string, ownerUid?: string | null) => ({ id, domainId: "cloud-technology", question: `Q ${id}`, answer: `A ${id}`, ownerUid });
const ids = (cs: { id: string }[]) => cs.map((c) => c.id).sort().join(",");

// Pure rules
const mixed = [card("g1"), card("g2", null), card("a1", "alice"), card("b1", "bob")];
expect("guest sees only guest cards", ids(visibleCards(mixed, null)) === "g1,g2");
expect("alice sees guest cards and her own, never bob's", ids(visibleCards(mixed, "alice")) === "a1,g1,g2");
expect("bob never sees alice's cards", !visibleCards(mixed, "bob").some((c) => c.id === "a1"));
expect("sign-out keeps guest cards only", ids(withoutAccountCards(mixed)) === "g1,g2");
expect("upload contains only the account's own cards", ids(accountCards(mixed, "alice")) === "a1");
const merged = mergeForSignIn([card("g1"), card("a-unsynced", "alice"), card("b-left", "bob")], [card("c1"), card("c2")], "alice");
expect("sign-in merge: guest kept, cloud adopted and owned, unsynced kept, other account's leftover dropped", ids(merged) === "a-unsynced,c1,c2,g1" && merged.filter((c) => c.ownerUid === "alice").length === 3);

// Server-side sanitising
const dirty = sanitizeCustomFlashcards([
  { id: "ok-1", question: "  What is S3?  ", answer: "Object storage", ownerUid: "mallory", difficulty: "Hard" },
  { id: "ok-1", question: "dup", answer: "dup" },
  { id: "", question: "no id", answer: "x" },
  { id: "bad id!!", question: "q", answer: "a" },
  { id: "empty", question: "   ", answer: "a" },
  "not an object",
  { id: "long", question: "q".repeat(999), answer: "a".repeat(999), awsTip: "t".repeat(999), difficulty: "Impossible" },
]);
expect("sanitize drops invalid, duplicate and empty cards", ids(dirty) === "badid,long,ok-1");
expect("sanitize never stores a client-supplied ownerUid", dirty.every((c) => c.ownerUid === undefined));
const long = dirty.find((c) => c.id === "long")!;
expect("sanitize bounds field sizes and drops unknown difficulty", long.question.length === 260 && long.answer.length === 520 && (long.awsTip || "").length === 320 && long.difficulty === undefined);
expect("sanitize caps the number of cards", sanitizeCustomFlashcards(Array.from({ length: MAX_CUSTOM_CARDS + 50 }, (_, i) => card(`c${i}`))).length === MAX_CUSTOM_CARDS);
expect("parse survives corrupt JSON", parseCustomFlashcards("{not json").length === 0 && parseCustomFlashcards(null).length === 0);

// Storage flow on one shared device
const make = (text: string) => mintCustomFlashcardRecord({ question: text, answer: `Answer to ${text}`, domainId: "cloud-technology" });

setCustomCardOwner(null);
const guestCard = make("Guest question");
expect("guest card is stamped as a guest card", !guestCard.ownerUid);

setCustomCardOwner("alice");
const aliceCard = make("Alice question");
expect("signed-in card is stamped with the account", aliceCard.ownerUid === "alice");
expect("alice sees her card and the guest card", ids(loadCustomFlashcards()) === ids([guestCard, aliceCard]));
expect("upload list for alice has only her card", ids(loadAccountCustomFlashcards("alice")) === aliceCard.id);

// Sign-out: Alice's card is wiped, the guest card stays
clearLocalProgress("alice");
setCustomCardOwner(null);
expect("after sign-out the guest card is still there", ids(loadCustomFlashcards()) === guestCard.id);
expect("after sign-out Alice's card is gone from storage", !(store.get(CUSTOM_FLASHCARDS_KEY) || "").includes("Alice question"));

// Bob signs in on the same device: never sees Alice's cards
setCustomCardOwner("bob");
applySignInCustomCards("bob", [{ id: "bob-cloud", domainId: "cloud-technology", question: "Bob cloud", answer: "x" }]);
expect("bob sees his cloud card and the guest card only", ids(loadCustomFlashcards()) === ids([guestCard, { id: "bob-cloud" }]));
expect("bob never sees alice's text", !JSON.stringify(loadCustomFlashcards()).includes("Alice question"));
clearLocalProgress("bob");
setCustomCardOwner(null);

// Alice signs back in: her cloud copy returns
setCustomCardOwner("alice");
applySignInCustomCards("alice", [{ id: aliceCard.id, domainId: "cloud-technology", question: aliceCard.question, answer: aliceCard.answer }]);
expect("alice's card returns from the cloud after sign-in, guest card unchanged", ids(loadCustomFlashcards()) === ids([guestCard, aliceCard]));
expect("alice does not see bob's card", !JSON.stringify(loadCustomFlashcards()).includes("Bob cloud"));

// Direct account switch without a sign-out in between: leftovers of the first account are hidden and dropped
setCustomCardOwner("carol");
applySignInCustomCards("carol", []);
expect("carol (direct switch) sees no card from alice", !JSON.stringify(loadCustomFlashcards()).includes("Alice question"));
expect("the leftover is removed from storage on the switch", !(store.get(CUSTOM_FLASHCARDS_KEY) || "").includes("Alice question"));

console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed");
process.exit(failed ? 1 : 0);
