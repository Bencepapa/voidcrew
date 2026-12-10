import { createInterface } from "node:readline";
import type { SharedMapHead } from "../src/editor/sharedMapHeads";
import type { WorldId } from "../src/game/worlds";

export async function confirmMapRemoval(
  world: WorldId, { id, title, saved_by, saved_at }: SharedMapHead,
  input: NodeJS.ReadableStream & { isTTY?: boolean } = process.stdin,
  output: NodeJS.WritableStream = process.stdout,
): Promise<boolean> {
  if (!input.isTTY) {
    output.write(`Kept map ${world}/${id} because stdin is not a TTY and removal requires confirmation.\n`);
    return false;
  }

  const prompt = `Remove map file ${world}/${id} (${JSON.stringify(title ?? "unknown title")}, deleted by ${JSON.stringify(saved_by ?? "unknown")} at ${JSON.stringify(saved_at ?? "unknown time")})? [y/N] `;
  const readline = createInterface({ input, output });
  return new Promise(resolve => {
    readline.once("close", () => resolve(false));
    readline.question(prompt, answer => {
      resolve(/^y(?:es)?$/i.test(answer.trim()));
      readline.close();
    });
  });
}
