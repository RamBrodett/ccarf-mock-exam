/**
 * Structural validator for the question bank.
 *
 *   npx tsx scripts/validate-questions.ts                       # every file in src/data/questions
 *   npx tsx scripts/validate-questions.ts src/data/questions/d1a.ts   # just one file
 *
 * Exits with code 1 when any hard error is found. Warnings never fail the run.
 */
import { readdirSync } from "node:fs";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
import { TASKS, SCENARIOS } from "../src/data/exam-meta";
import type { SeedQuestion } from "../src/data/types";

const dir = resolve(process.cwd(), "src/data/questions");
const args = process.argv.slice(2);
const files = args.length
  ? args.map((a) => resolve(process.cwd(), a))
  : readdirSync(dir)
      .filter((f) => f.endsWith(".ts") && f !== "index.ts")
      .map((f) => join(dir, f));

const errors: string[] = [];
const warnings: string[] = [];
const err = (id: string, m: string) => errors.push(`  ✗ ${id}: ${m}`);
const warn = (id: string, m: string) => warnings.push(`  ! ${id}: ${m}`);

const LETTER_REF = [
  /\b[Oo]ptions?\s+\(?[A-D]\)?(?![A-Za-z])/,
  /\b[Cc]hoices?\s+\(?[A-D]\)?(?![A-Za-z])/,
  /\b[Aa]nswers?\s+\(?[A-D]\)?(?![A-Za-z])/,
  /\([A-D]\)/,
  /(^|\s)[A-D]\)\s/,
];

const taskIds = new Set<string>(TASKS.map((t) => t.id));
const scenarioIds = new Set<number>(SCENARIOS.map((s) => s.id));
const seenIds = new Map<string, string>();
const seenStems = new Map<string, string>();
const all: SeedQuestion[] = [];

function unbalancedTicks(s: string): boolean {
  const noFences = s.replace(/```[\s\S]*?```/g, "");
  return ((noFences.match(/`/g) ?? []).length % 2) !== 0;
}

async function main() {
  for (const file of files) {
    let mod: Record<string, unknown>;
    try {
      mod = await import(pathToFileURL(file).href);
    } catch (e) {
      errors.push(`  ✗ ${file}: failed to import — ${(e as Error).message}`);
      continue;
    }
    const arrays = Object.values(mod).filter(Array.isArray) as SeedQuestion[][];
    if (arrays.length === 0) errors.push(`  ✗ ${file}: no exported question array found`);
    for (const q of arrays.flat()) {
      const id = q?.id ?? "<missing id>";
      all.push(q);

      if (typeof q.id !== "string" || !/^(q[1-5]\.[1-7]-\d{2}|g-\d{2})$/.test(q.id)) err(id, "id must look like q1.3-04 or g-01");
      if (seenIds.has(id)) err(id, `duplicate id (also in ${seenIds.get(id)})`);
      seenIds.set(id, file);

      if (!taskIds.has(q.task)) err(id, `unknown task "${q.task}"`);
      else if (String(q.domain) !== q.task.split(".")[0]) err(id, `domain ${q.domain} does not match task ${q.task}`);
      if (id.startsWith("q") && id.slice(1).split("-")[0] !== q.task) err(id, `id prefix does not match task ${q.task}`);
      if (!scenarioIds.has(q.scenario)) err(id, `scenario must be 1-6, got ${q.scenario}`);
      if (![1, 2, 3].includes(q.difficulty)) err(id, "difficulty must be 1, 2 or 3");
      if (!["guide", "original"].includes(q.source)) err(id, 'source must be "guide" or "original"');

      if (typeof q.stem !== "string" || q.stem.trim().length < 60) err(id, "stem missing or shorter than 60 chars (questions must be situational)");
      if (!Array.isArray(q.options) || q.options.length !== 4) {
        err(id, "options must have exactly 4 entries");
        continue;
      }
      if (q.options.some((o) => typeof o !== "string" || o.trim().length < 8)) err(id, "every option needs real text (≥ 8 chars)");
      if (new Set(q.options.map((o) => o.trim().toLowerCase())).size !== 4) err(id, "options must be distinct");
      if (![0, 1, 2, 3].includes(q.answer)) err(id, "answer must be 0, 1, 2 or 3");

      if (typeof q.explanation !== "string" || q.explanation.trim().length < 80) err(id, "explanation missing or shorter than 80 chars");
      if (!Array.isArray(q.whyNot) || q.whyNot.length !== 4) err(id, "whyNot must have exactly 4 entries (null at the correct index)");
      else {
        q.whyNot.forEach((w, i) => {
          if (i === q.answer) {
            if (w !== null) err(id, `whyNot[${i}] must be null (it is the correct option)`);
          } else if (typeof w !== "string" || w.trim().length < 15) err(id, `whyNot[${i}] must explain why that option is wrong (≥ 15 chars)`);
        });
      }
      if (typeof q.basis !== "string" || q.basis.trim().length < 8) err(id, "basis (exam-guide reference) is missing");

      const texts: [string, string][] = [
        ["stem", q.stem],
        ["explanation", q.explanation],
        ...q.options.map((o, i): [string, string] => [`options[${i}]`, o]),
        ...((q.whyNot ?? []).map((w, i) => [`whyNot[${i}]`, w ?? ""]) as [string, string][]),
      ];
      for (const [label, text] of texts) {
        if (typeof text !== "string") continue;
        if (LETTER_REF.some((re) => re.test(text))) err(id, `${label} refers to an option by letter — options are shuffled, refer to them by content`);
        if (unbalancedTicks(text)) err(id, `${label} has an unbalanced backtick`);
      }

      const key = q.stem.trim().toLowerCase().replace(/\s+/g, " ");
      if (seenStems.has(key)) err(id, `duplicate stem (also ${seenStems.get(key)})`);
      seenStems.set(key, id);

      const lens = q.options.map((o) => o.length);
      const correctLen = lens[q.answer];
      if (correctLen === Math.max(...lens) && correctLen > 1.4 * (lens.reduce((a, b) => a + b, 0) - correctLen) / 3)
        warn(id, "correct option is much longer than the distractors (a test-wiseness tell)");
    }
  }

  // ---- summary ----
  const by = <K extends string | number>(f: (q: SeedQuestion) => K) => {
    const m = new Map<K, number>();
    for (const q of all) m.set(f(q), (m.get(f(q)) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => String(a[0]).localeCompare(String(b[0]), undefined, { numeric: true }));
  };
  const fmt = (e: [unknown, number][]) => e.map(([k, v]) => `${k}:${v}`).join("  ");
  const longest = all.filter((q) => q.options.length === 4 && q.options[q.answer].length === Math.max(...q.options.map((o) => o.length))).length;

  console.log(`\nQuestion bank — ${all.length} questions in ${files.length} file(s)`);
  console.log(`  by domain    ${fmt(by((q) => q.domain))}`);
  console.log(`  by task      ${fmt(by((q) => q.task))}`);
  console.log(`  by scenario  ${fmt(by((q) => q.scenario))}`);
  console.log(`  by difficulty ${fmt(by((q) => q.difficulty))}`);
  console.log(`  answer index ${fmt(by((q) => q.answer))}`);
  if (all.length) console.log(`  correct option is the longest: ${longest}/${all.length} (${Math.round((100 * longest) / all.length)}%; ~25% is ideal)`);
  if (warnings.length) console.log(`\n${warnings.length} warning(s):\n${warnings.join("\n")}`);
  if (errors.length) {
    console.log(`\n${errors.length} ERROR(S):\n${errors.join("\n")}\n`);
    process.exit(1);
  }
  console.log("\nOK — no structural errors.\n");
}

main();
