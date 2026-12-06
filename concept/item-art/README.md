# Item art (frameless, transparent)

77 icons: the 49 weapons of the Drive sheet "Táblázatok" (Fegyverek) plus today's items (gear, potions, ingredients, pouches, mortars).

- `items.py` – catalogue (file id, Hungarian name, English look) per sheet
- `build.py prompts` – writes `prompts/<sheet>.txt`; `build.py cut [sheet…]` – cuts `sheets/<sheet>.png` (magenta background) into `out/<id>.webp` with alpha
- `run-sheet.sh <sheet>` – asks the Codex CLI (image generation) for one sheet, with the framed reference sheets as style
- The generator's safety filter sometimes blocks weapon sheets; the prompt says these are isolated game props, no characters or combat. Retrying the same prompt usually works.
- Not wired into the game or mockup yet.
