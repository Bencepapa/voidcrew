import assert from 'node:assert/strict';
// @ts-expect-error plain script without types
import { addedLines, findDuplicates } from './find-duplicate-blocks.mjs';

const block = ['const a = 1;', 'const b = 2;', 'const c = 3;', 'const d = 4;', 'const e = 5;'];
const all = (lines: string[]) => new Set(lines.map((_, i) => i + 1));
const file = (path: string, lines: string[], added = all(lines)) => ({ path, lines, added });

assert.equal(findDuplicates([file('a.ts', block)]).length, 0);
assert.equal(findDuplicates([file('a.ts', [...block, 'x();', ...block])]).length, 1);
assert.equal(findDuplicates([file('a.ts', block), file('b.ts', block, new Set())]).length, 1);
// an old duplicate the diff did not add is not its fault
assert.equal(findDuplicates([file('a.ts', [...block, ...block], new Set())]).length, 0);
assert.equal(findDuplicates([file('a.ts', block.slice(1)), file('b.ts', block.slice(1))]).length, 0);
assert.equal(findDuplicates([file('a.ts', ['}', '}', '}', '}', '}', 'y();', '}', '}', '}', '}', '}'])]).length, 0);
assert.deepEqual([...addedLines('@@ -1 +2,3 @@\n@@ -9,2 +12 @@\n@@ -4 +5,0 @@\n')], [2, 3, 4, 12]);
console.log('find-duplicate-blocks ok');
