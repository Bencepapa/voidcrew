import type { StoryAuthorProblem } from "../game/story/storyAuthorChecks";
import type { StoryProblem } from "../game/story/storyParse";
import type { StoryDiagnostic } from "../game/story/storyDiagnostics";
import { t } from "../i18n";

export function storyProblemMessage(problem: StoryProblem | StoryAuthorProblem): string {
  if ("detail" in problem) return t(`story.problem.${problem.detail.kind}`, { id: problem.detail.id });
  return storyDiagnosticText(problem);
}

export function storyDiagnosticText(issue: StoryDiagnostic): string {
  if (!issue.translation) return issue.message;
  const { name, args } = issue.translation;
  return t(`story.diagnostic.${name}`, Object.fromEntries(Object.entries(args)
    .map(([key, value]) => [key, typeof value === "object" ? storyDiagnosticText(value) : value ?? "?"])));
}

export function storyProblemLine(problem: StoryProblem | StoryAuthorProblem): string {
  const where = problem.passage ? `${problem.file} / ${problem.passage}` : problem.file;
  const line = problem.line === undefined ? "" : ` · ${t("story.sourceLine", { line: problem.line })}`;
  return `${where}${line} · ${storyProblemMessage(problem)}`;
}

export function StoryProblems({ problems }: { problems: readonly (StoryProblem | StoryAuthorProblem)[] }) {
  return <details open className="rounded border border-neutral-800 p-2">
    <summary className="cursor-pointer font-semibold">{t("story.problems", { count: problems.length })}</summary>
    {problems.length ? <ul className="mt-1 flex flex-col gap-1 break-words text-xs">
      {problems.map((problem, i) => <li key={i} className={problem.severity === "error" ? "text-red-300" : "text-yellow-300"}>
        <strong>{t(`story.severity.${problem.severity}`)}</strong>{" "}{storyProblemLine(problem)}
      </li>)}
    </ul> : <p className="mt-1 text-xs text-emerald-300">{t("dialogue.noProblems")}</p>}
  </details>;
}
