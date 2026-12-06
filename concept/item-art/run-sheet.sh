#!/bin/bash
# usage: ./run-sheet.sh s06-ingredients   (needs the Codex CLI with image generation)
S=$1; cd "$(dirname "$0")"
REF="../ui-review/generated"
{ echo "Use your image generation tool to create the image described below, with the attached images as the style reference. Then copy the generated PNG to sheets/$S.png (relative to the working directory, create nothing else) and answer only with the final path. Do not edit any other files."; echo; cat prompts/$S.txt; } | codex exec -s workspace-write -i "$REF/10 komponensek.png" -i "$REF/7 osztalyikonok.png" - 
