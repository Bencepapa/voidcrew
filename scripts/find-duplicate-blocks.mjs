// Usage: node scripts/find-duplicate-blocks.mjs <worktree> <base-ref>
// Fails if the diff adds a block of 5 or more identical lines that stands somewhere else in the changed files too.
// Lines are compared without surrounding space; blank lines are skipped; a window needs at least 3 lines with a letter
// or digit (runs of closing braces are not a duplicate). Reports (tasks/) are not looked at.
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export const SIZE = 5;

// files: [{ path, lines: string[], added: Set<lineNumber> }] - line numbers start at 1
export function findDuplicates(files) {
  const seen = new Map();
  for (const { path, lines, added } of files) {
    const solid = lines.map((text, i) => ({ text: text.trim(), n: i + 1 })).filter(line => line.text);
    for (let i = 0; i + SIZE <= solid.length; i++) {
      const window = solid.slice(i, i + SIZE);
      if (window.filter(line => /[\p{L}\p{N}]/u.test(line.text)).length < 3) continue;
      const key = window.map(line => line.text).join('\n');
      const place = { path, from: window[0].n, to: window[SIZE - 1].n, fresh: window.every(line => added.has(line.n)) };
      const places = seen.get(key) ?? [];
      // overlapping windows of one repetitive run count once
      if (!places.some(p => p.path === path && p.to >= place.from)) places.push(place);
      seen.set(key, places);
    }
  }
  const found = [];
  const reported = [];
  for (const places of seen.values()) {
    if (places.length < 2 || !places.some(p => p.fresh)) continue;
    const first = places.find(p => p.fresh);
    if (reported.some(p => p.path === first.path && p.to >= first.from && p.from <= first.to)) continue;
    reported.push(first);
    found.push(places);
  }
  return found;
}

// the new-side line numbers a unified diff with no context adds
export function addedLines(diff) {
  const added = new Set();
  for (const match of diff.matchAll(/^@@ -\S+ \+(\d+)(?:,(\d+))? @@/gm)) {
    const start = Number(match[1]);
    for (let i = 0; i < Number(match[2] ?? 1); i++) added.add(start + i);
  }
  return added;
}

function main(dir, base) {
  const git = (...args) => execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8', maxBuffer: 1 << 28 });
  const paths = git('diff', '--name-only', '--no-renames', '--diff-filter=AM', `${base}...HEAD`)
    .split('\n').filter(path => path && !path.startsWith('tasks/') && /\.(m?[jt]sx?|sh|css|md)$/.test(path));
  const files = paths.map(path => ({
    path,
    lines: git('show', `HEAD:${path}`).split(/\r?\n/),
    added: addedLines(git('diff', '--unified=0', `${base}...HEAD`, '--', path)),
  }));
  const found = findDuplicates(files);
  for (const places of found) console.log(`duplicated block: ${places.map(p => `${p.path}:${p.from}-${p.to}`).join(' = ')}`);
  if (!found.length) console.log(`no duplicated blocks (${files.length} files)`);
  return found.length ? 1 : 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exitCode = main(process.argv[2], process.argv[3]);
