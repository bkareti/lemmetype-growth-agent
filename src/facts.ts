import { readFileSync } from "node:fs";
import { resolve } from "node:path";

export interface Fact {
  id: string;
  text: string;
}

const FACT_LINE = /^\s*-\s*(F\d{2,3}):\s*(.+?)\s*$/;

/** Parse `knowledge/product_facts.md`. Only lines like `- F01: ...` count as facts. */
export function parseFacts(markdown: string): Map<string, Fact> {
  const facts = new Map<string, Fact>();
  for (const line of markdown.split(/\r?\n/)) {
    const m = FACT_LINE.exec(line);
    if (!m) continue;
    const [, id, text] = m;
    if (facts.has(id)) throw new Error(`Duplicate fact id ${id} in product_facts.md`);
    facts.set(id, { id, text });
  }
  if (facts.size === 0) throw new Error("product_facts.md has no facts (expected lines like '- F01: ...')");
  return facts;
}

export function loadFacts(root = process.cwd()): Map<string, Fact> {
  return parseFacts(readFileSync(resolve(root, "knowledge/product_facts.md"), "utf8"));
}

export function loadFaq(root = process.cwd()): string {
  return readFileSync(resolve(root, "knowledge/faq.md"), "utf8");
}
