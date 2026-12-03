/**
 * Reads a Professor Cloud reply into blocks the chat can draw: explanation, trade-off, exam trap, concept check and
 * the answer choices. Fixed rules on the reply text, so saved chats get the same layout as new ones.
 */
export interface QuizOption {
  key: string;
  text: string;
}

export type SectionKind = "text" | "tradeoff" | "trap" | "check";

export interface AnswerSection {
  kind: SectionKind;
  title?: string;
  body: string;
}

export interface ProfessorAnswer {
  sections: AnswerSection[];
  options: QuizOption[];
  /** Knowledge note numbers the reply cites, for example "KB1". */
  citations: string[];
}

const ANSWER_TAG = /\*{0,2}\[Answer:\s*([A-D])?\]?\*{0,2}/gi;

export function extractAnswer(raw: string): { text: string; answer?: string } {
  let answer: string | undefined;
  const text = raw.replace(ANSWER_TAG, (_m, letter?: string) => {
    if (letter) answer = letter.toUpperCase();
    return "";
  });
  return { text: text.trim(), answer };
}

/** Same length as the input, with code blocks blanked, so letters inside diagrams are never read as choices. */
const maskCode = (text: string) => text.replace(/```[\s\S]*?(```|$)/g, (block) => block.replace(/[^\n]/g, " "));

interface Marker {
  key: string;
  start: number;
  textStart: number;
}

// "A) x" anywhere after a space, or "A. x" / "A: x" at the start of a line (mid-sentence "plan B. Then" is not a choice).
const MARKER = /(^[ \t]*(?:[-*][ \t]+)?\*{0,2}([A-D])[).:]\*{0,2}[ \t]+)|((?<=[ \t])\*{0,2}([A-D])\)\*{0,2}[ \t]+)/gm;

/** The last run of choices lettered A, B, C (and D) in order. Fewer than three is ordinary text. */
export function findOptions(text: string): { options: QuizOption[]; start: number; end: number } | null {
  const masked = maskCode(text);
  const markers: Marker[] = [...masked.matchAll(MARKER)].map((m) => ({ key: m[2] || m[4], start: m.index!, textStart: m.index! + m[0].length }));
  for (let i = markers.length - 1; i >= 0; i--) {
    if (markers[i].key !== "A") continue;
    const run = [markers[i]];
    for (let j = i + 1; j < markers.length && run.length < 4; j++) {
      if (markers[j].key === "ABCD"[run.length]) run.push(markers[j]);
    }
    if (run.length < 3) continue;
    const last = run[run.length - 1];
    const lineEnd = text.indexOf("\n", last.textStart);
    const end = lineEnd < 0 ? text.length : lineEnd;
    const options = run.map((m, n) => ({
      key: m.key,
      text: text.slice(m.textStart, n + 1 < run.length ? run[n + 1].start : end).replace(/\s+/g, " ").replace(/^\*\*|\*\*$/g, "").trim(),
    }));
    if (options.every((o) => o.text)) return { options, start: run[0].start, end };
  }
  return null;
}

const KINDS: [SectionKind, RegExp][] = [
  ["check", /concept check|checkpoint|knowledge check|quick check|your turn|scenario (check|question)/i],
  ["trap", /\btraps?\b|distractor/i],
  ["tradeoff", /trade-?offs?/i],
];
const kindOf = (title: string): SectionKind => KINDS.find(([, re]) => re.test(title))?.[0] ?? "text";
const cleanTitle = (title: string) => title.replace(/[*_#`]/g, "").replace(/^[^\p{L}\p{N}]+/u, "").replace(/[:\s]+$/, "").trim();

/** A line that is only a heading, or a known label followed by its text ("Architectural Trade-Off: ..."). */
function readHeading(line: string): { title: string; rest: string } | null {
  const hashed = line.match(/^\s{0,3}#{1,6}\s+(.+?)\s*#*\s*$/);
  if (hashed) return { title: cleanTitle(hashed[1]), rest: "" };
  const bold = line.match(/^\s*(?:[^\p{L}\p{N}*]{1,4}\s*)?\*\*([^*]{3,90})\*\*:?\s*$/u);
  if (bold && !/[.?!]$/.test(bold[1])) return { title: cleanTitle(bold[1]), rest: "" };
  const plain = cleanTitle(line);
  if (plain.length <= 70 && !/[.?!,]$/.test(plain) && kindOf(plain) !== "text" && /^(\s*[^\p{L}\p{N}]{0,4}\s*)?(CLF-C02 |AWS |The )?(Architectural |Exam |Concept |Quick |Knowledge |Keyword |Distractor )/u.test(line.replace(/\*/g, ""))) {
    return { title: plain, rest: "" };
  }
  const label = line.match(/^\s*(?:[^\p{L}\p{N}*]{1,4}\s*)?\*{0,2}((?:CLF-C02 |AWS )?(?:Architectural Trade-?Offs?|(?:Exam )?(?:Keyword )?Trap(?: to Avoid)?|Concept Check|Checkpoint)[^:*]{0,60})\*{0,2}:\*{0,2}\s+(.+)$/iu);
  if (label) return { title: cleanTitle(label[1]), rest: label[2] };
  return null;
}

export function splitSections(text: string): AnswerSection[] {
  const sections: AnswerSection[] = [{ kind: "text", body: "" }];
  let inCode = false;
  for (const line of text.split("\n")) {
    if (/^\s*```/.test(line)) inCode = !inCode;
    const heading = inCode || /^\s*```/.test(line) ? null : readHeading(line);
    if (heading) sections.push({ kind: kindOf(heading.title), title: heading.title, body: heading.rest });
    else sections[sections.length - 1].body += `${sections[sections.length - 1].body ? "\n" : ""}${line}`;
  }
  return sections
    .map((s) => ({ ...s, body: s.body.replace(/^(\s*---+\s*\n)+|(\n\s*---+\s*)+$/g, "").trim() }))
    .filter((s) => s.body || s.title);
}

/** Markdown joins single line breaks into one paragraph; keep the tutor's line breaks outside code blocks. */
export function keepLineBreaks(markdown: string): string {
  return markdown
    .split(/(```[\s\S]*?(?:```|$))/)
    .map((part) => (part.startsWith("```") ? part : part.replace(/([^\n ])[ \t]*\n(?!\n)/g, "$1  \n")))
    .join("");
}

/**
 * `quiz` true: the choices are returned for buttons and removed from the text, so they are shown once.
 * `quiz` false (no answer to grade against, or still arriving): the choices stay in the text, one per line.
 */
export function readProfessorAnswer(raw: string, quiz: boolean): ProfessorAnswer {
  let { text } = extractAnswer(raw);
  const citations = [...new Set([...maskCode(text).matchAll(/\[(KB\d+)\]/g)].map((m) => m[1]))];
  text = text.replace(/[ \t]*\[KB\d+\]/g, "");
  const found = findOptions(text);
  let options: QuizOption[] = [];
  if (found) {
    const before = text.slice(0, found.start).trimEnd();
    const after = text.slice(found.end).trim();
    if (quiz) {
      options = found.options;
      text = [before, after].filter(Boolean).join("\n\n");
    } else {
      text = [before, found.options.map((o) => `- **${o.key})** ${o.text}`).join("\n"), after].filter(Boolean).join("\n\n");
    }
  }
  return { sections: splitSections(text), options, citations };
}

/** The graded choices of a finished reply, or none when it has no usable quiz. */
export function quizFrom(raw: string, answer?: string): QuizOption[] {
  const options = findOptions(extractAnswer(raw).text)?.options ?? [];
  return answer && options.some((o) => o.key === answer) ? options : [];
}
