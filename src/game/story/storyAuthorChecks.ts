import { EMPTY_CONTEXT, evalBool, type Expr } from "./expr";
import { allNodes, parseStoryFile, type ExprRef, type StoryBundle, type StoryProblem } from "./storyParse";
import type { StorySource } from "./storyBundle";

export interface StoryAuthorProblem extends StoryProblem {
  detail: { kind: "removedPassage" | "removedVariable" | "removedQuest" | "missingItem"; id: string };
}

/** Renames are detected as removals of the old save keys. */
export function storyRevisionWarnings(previous: StorySource, twee: string): StoryAuthorProblem[] {
  const { id } = previous;
  const before = parseStoryFile(previous.twee, id);
  const after = parseStoryFile(twee, id);
  const warnings: StoryAuthorProblem[] = [];
  function removed(kind: StoryAuthorProblem["detail"]["kind"], identifier: string, label: string, passage?: string) {
    warnings.push({
      severity: "warning", file: id, passage, detail: { kind, id: identifier },
      message: `${label} "${identifier}" was removed or renamed since the previous published revision.`,
    });
  }
  for (const name of before.order) if (!Object.hasOwn(after.passages, name)) removed("removedPassage", name, "Passage", name);
  for (const name of new Set([...Object.keys(before.vars), ...(before.bindings?.keys() ?? [])])) {
    if (!Object.hasOwn(after.vars, name) && !after.bindings?.has(name)) {
      removed("removedVariable", name, "Variable", !before.harlowe || before.sourceLines?.has("FileData") ? "FileData" : undefined);
    }
  }
  const quests = new Set(after.quests.map(q => q.id));
  for (const q of before.quests) if (!quests.has(q.id)) removed("removedQuest", q.id, "Quest", q.passage);
  return warnings;
}

const itemId = (expr: Expr): string | undefined =>
  expr.t === "call" && expr.fn === "has" && expr.args[0]?.t === "lit" ? String(expr.args[0].v) : undefined;

/** Recognize positive possession tests, including numeric comparisons such as has(ore) >= 3. */
function requestedItems(expr: Expr): string[] {
  const direct = itemId(expr);
  if (direct !== undefined) return [direct];
  if (expr.t !== "bin") return [];
  if (expr.op === "&&" || expr.op === "||") return [...requestedItems(expr.l), ...requestedItems(expr.r)];
  const left = expr.r.t === "lit" && typeof expr.r.v === "number" ? itemId(expr.l) : undefined;
  const right = expr.l.t === "lit" && typeof expr.l.v === "number" ? itemId(expr.r) : undefined;
  const item = left ?? right;
  if (item === undefined) return [];
  return evalBool(expr, EMPTY_CONTEXT) ? [] : [item];
}

export function storyItemWarnings(bundle: StoryBundle, placed: ReadonlySet<string>): StoryAuthorProblem[] {
  const available = new Set(placed);
  const conditions: { file: string; passage: string; ref?: ExprRef }[] = [];
  for (const file of Object.values(bundle.files)) for (const passage of Object.values(file.passages)) {
    const add = (ref?: ExprRef) => conditions.push({ file: file.id, passage: passage.name, ref });
    add(passage.header.when);
    add(passage.header.readyWhen);
    for (const next of passage.header.nexts) add(next.when);
    for (const node of allNodes(passage.nodes)) {
      if (node.k === "if") add(node.cond);
      if (node.k === "choice") add(node.guard);
      if (node.k === "cmd" && node.cmd.kind === "give" && node.cmd.n > 0) available.add(node.cmd.item);
    }
  }
  const out: StoryAuthorProblem[] = [];
  const seen = new Set<string>();
  for (const { file, passage, ref } of conditions) for (const item of ref?.expr ? requestedItems(ref.expr) : []) {
    const key = JSON.stringify([file, passage, item]);
    if (available.has(item) || seen.has(key)) continue;
    seen.add(key);
    out.push({ severity: "warning", file, passage, detail: { kind: "missingItem", id: item },
      message: `No known source for item "${item}" required by has().` });
  }
  return out;
}
