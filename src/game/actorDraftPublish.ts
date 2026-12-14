import { actorDefinitionOf, actorGridValid, readActorDefinition, type ActorDefinition } from "./sharedActorDefinition";

type ActorDraftInput = Parameters<typeof actorDefinitionOf>[0] & { diffuse: unknown };
export type ActorPublishIssue = "name" | "sheet" | "grid" | "idle" | "definition";

export function checkActorDraftPublication(draft: ActorDraftInput): {
  issues: ActorPublishIssue[];
  definition?: ActorDefinition;
} {
  const issues: ActorPublishIssue[] = [];
  if (!draft.name.trim() || draft.name.trim().length > 100) issues.push("name");
  if (!draft.diffuse) issues.push("sheet");
  else if (!actorGridValid(draft.width, draft.height, draft.cols, draft.roles.length)) issues.push("grid");
  if (draft.roles.filter(role => role === "idle").length !== 1) issues.push("idle");
  if (issues.length) return { issues };

  const definition = readActorDefinition(actorDefinitionOf(draft));
  return definition ? { definition, issues } : { issues: ["definition"] };
}
