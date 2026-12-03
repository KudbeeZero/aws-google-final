export interface DiffLine {
  kind: "same" | "add" | "remove";
  text: string;
}

/** Line diff by longest common subsequence. Inputs are small (the AI fix caps template size). */
export function lineDiff(before: string, after: string): DiffLine[] {
  const a = before.replace(/\r\n/g, "\n").replace(/\n+$/, "").split("\n").slice(0, 1500);
  const b = after.replace(/\r\n/g, "\n").replace(/\n+$/, "").split("\n").slice(0, 1500);
  const len = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) len[i][j] = a[i] === b[j] ? len[i + 1][j + 1] + 1 : Math.max(len[i + 1][j], len[i][j + 1]);
  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      out.push({ kind: "same", text: a[i] });
      i++;
      j++;
    } else if (i < a.length && (j >= b.length || len[i + 1][j] >= len[i][j + 1])) out.push({ kind: "remove", text: a[i++] });
    else out.push({ kind: "add", text: b[j++] });
  }
  return out;
}

/** Changed lines with `context` unchanged lines around them; longer unchanged stretches become one "skip" line. */
export function collapseDiff(lines: DiffLine[], context = 3): (DiffLine | { kind: "skip"; text: string })[] {
  const keep = lines.map((_, i) => lines.slice(Math.max(0, i - context), i + context + 1).some((l) => l.kind !== "same"));
  const out: (DiffLine | { kind: "skip"; text: string })[] = [];
  for (let i = 0; i < lines.length; ) {
    if (keep[i]) {
      out.push(lines[i++]);
      continue;
    }
    let j = i;
    while (j < lines.length && !keep[j]) j++;
    out.push({ kind: "skip", text: `... ${j - i} unchanged line${j - i === 1 ? "" : "s"}` });
    i = j;
  }
  return out;
}
