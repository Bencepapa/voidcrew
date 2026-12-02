import { useEffect, useState } from "react";
import type { GameMap, Vec2 } from "../game/types";
import { t } from "../i18n";
import { markEditorPerformance } from "./editPerformance";
import { ProblemsPanel } from "./ProblemsPanel";
import { useSharedSounds } from "./sharedSounds";
import { validateMap, type Problem } from "./validate";

interface MapProblemsProps {
  map: GameMap;
  skyLoaded: boolean;
  onFix: (code: "inWall" | "duplicate") => void;
  onGoto: (cell: Vec2) => void;
}

const EDIT_SETTLE_MS = 120;

export function MapProblems({ map, skyLoaded, onFix, onGoto }: MapProblemsProps) {
  // (a shared sound may finish loading while the panel is open: its warning goes away without an edit)
  const sharedSounds = useSharedSounds();
  const [report, setReport] = useState<{ map: GameMap; skyLoaded: boolean; problems: Problem[] }>();

  useEffect(() => {
    let frame = 0;
    const timer = window.setTimeout(() => {
      // Give the viewport a rendering opportunity before walking the map.
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => {
          markEditorPerformance("validation-start");
          const problems = validateMap(map);
          markEditorPerformance("validation-end");
          setReport({ map, skyLoaded, problems });
        });
      });
    }, EDIT_SETTLE_MS);

    return () => {
      window.clearTimeout(timer);
      cancelAnimationFrame(frame);
    };
  }, [map, skyLoaded, sharedSounds]);

  const problems = report?.map === map && report.skyLoaded === skyLoaded ? report.problems : undefined;
  const summary = problems ? t("minimap.problems", { count: problems.length }) : t("minimap.checkingProblems");
  return <details className="mt-2 shrink-0 text-xs">
    <summary className="cursor-pointer">{summary}</summary>
    {problems
      ? <ProblemsPanel problems={problems} onFix={onFix} onGoto={onGoto} />
      : <p className="px-2 py-1" role="status">{summary}</p>}
  </details>;
}
