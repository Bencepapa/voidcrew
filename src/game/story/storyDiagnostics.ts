import type { storyDiagnosticsEn } from "../../i18n/en/storyDiagnostics";

type DiagnosticName = keyof typeof storyDiagnosticsEn extends `story.diagnostic.${infer Name}` ? Name : never;
type DiagnosticArg = string | number | undefined | StoryDiagnostic;

export interface StoryDiagnostic {
  message: string;
  translation?: { name: DiagnosticName; args: Record<string, DiagnosticArg> };
}

/** Keep the English message for logs and carry structured arguments for the panel. */
export const diagnostic = (name: DiagnosticName) => (parts: TemplateStringsArray, ...values: DiagnosticArg[]): StoryDiagnostic => ({
  message: parts.reduce((message, part, index) => {
    const value = values[index - 1];
    return message + (index ? typeof value === "object" ? value.message : String(value) : "") + part;
  }, ""),
  translation: { name, args: Object.fromEntries(values.entries()) },
});

export function withCommandLine(issue: StoryDiagnostic, line: string): StoryDiagnostic {
  const translation = issue.translation;
  return {
    message: `${issue.message}: ${line}`,
    ...(translation && { translation: { ...translation, args: { ...translation.args, line } } }),
  };
}
