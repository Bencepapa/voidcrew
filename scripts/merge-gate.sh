#!/usr/bin/env bash
# Usage: scripts/merge-gate.sh <task-name> <worktree-dir> [base-ref]
# Run from the integration worktree: the task file (and so the allowed scope) is read from here, not from the branch.
# Checks, in order: committed tree, file scope, duplicated blocks, full test suite (npm run check).
set -u
here="$(cd "$(dirname "$0")/.." && pwd)"
task="${1:?task name}"; dir="${2:?worktree dir}"; base="${3:-agent/integration}"
file="$here/tasks/$task.md"
fail() { echo "GATE FAIL: $*"; exit 1; }
[ -f "$file" ] || fail "no task file $file"
[ -z "$(git -C "$dir" status --porcelain)" ] || fail "uncommitted changes in $dir: $(git -C "$dir" status --short)"
mapfile -t scope < <(awk '/^## /{on=($0=="## Scope")} on && /^- /{print substr($0,3)}' "$file" | tr -d '\r')
[ "${#scope[@]}" -gt 0 ] || fail "task declares no scope"
mapfile -t changed < <(git -C "$dir" diff --name-only --no-renames "$base...HEAD")
[ "${#changed[@]}" -gt 0 ] || fail "no changes against $base"
outside=()
for path in "${changed[@]}"; do
  ok=0
  for allowed in "${scope[@]}"; do [[ "$path" == $allowed ]] && ok=1; done
  [ $ok = 1 ] || outside+=("$path")
done
[ "${#outside[@]}" = 0 ] || fail "files outside the declared scope: ${outside[*]}"
echo "scope ok (${#changed[@]} files)"
node "$here/scripts/find-duplicate-blocks.mjs" "$dir" "$base" || fail "duplicated blocks"
(cd "$dir" && npm run check -- --quiet) || fail "test suite"
echo "GATE PASS: $task"
