# Common rules for every task (EDITOR_UI_PLAN.md sections 17.1 and 19 step 1)

- Work only in your own worktree. Never touch C:\dev\js\voidcrew or another worktree. Never push, merge or switch branches.
- `node_modules` is already available from the parent folder: do not install anything, do not add dependencies.
- Change only files listed under "Scope" in your task file. The gate rejects everything else.
- The gate also rejects any block of 5 or more identical lines that your change adds twice (or copies from a changed file). Factor shared code out.
- Hard budget: 150k tokens. Read only what you need. If you are running out, stop, commit what passes and say so in the report.
- Before finishing: `npm run check` must pass. Commit on your branch.
- Write `tasks/reports/<task-name>/REPORT.md` with: files changed, tests run (command and result), open issues, tokens used if you know them.
