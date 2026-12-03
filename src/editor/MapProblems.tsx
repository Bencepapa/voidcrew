import { TriangleAlert } from "lucide-react";
import { toned } from "./groupTones";
import { useDialogueLibraries } from "../game/dialogueCatalog";
import { useShopIds } from "../game/shopCatalog";
import { useSharedImages } from "../render/sharedImages";
import { useSharedActorVersion } from "./sharedActors";
import { useDoorCatalog } from "./sharedDoorTypes";
import { useSharedPropVersion } from "./sharedProps";
import { useSharedSounds } from "./sharedSounds";
import { useTextureVersion } from "./textureLibrary";
import { useEffect, useState, useSyncExternalStore } from "react";
import type { GameMap, Vec2 } from "../game/types";
import { t } from "../i18n";
import { markEditorPerformance } from "./editPerformance";
import { assetRetirementVersion, subscribeAssetRetirements } from "./assetRetirements";
import { ProblemsPanel } from "./ProblemsPanel";
import { validateMap, type Problem } from "./validate";

interface MapProblemsProps {
  map: GameMap;
  skyLoaded: boolean;
  onFix: (code: "inWall" | "duplicate") => void;
  onGoto: (cell: Vec2) => void;
}

const EDIT_SETTLE_MS = 120;

export function MapProblems({ map, skyLoaded, onFix, onGoto }: MapProblemsProps) {
  const retirements = useSyncExternalStore(subscribeAssetRetirements, assetRetirementVersion);
  const images = useSharedImages();
  const sounds = useSharedSounds();
  const textures = useTextureVersion();
  const props = useSharedPropVersion();
  const actors = useSharedActorVersion();
  const doors = useDoorCatalog();
  const shops = useShopIds();
  const dialogues = useDialogueLibraries();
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
  }, [map, skyLoaded, retirements, images, sounds, textures, props, actors, doors, shops, dialogues]);

  const problems = report?.map === map && report.skyLoaded === skyLoaded ? report.problems : undefined;
  const summary = problems ? t("minimap.problems", { count: problems.length }) : t("minimap.checkingProblems");
  return <details {...toned("gold")} className="mt-2 shrink-0 overflow-hidden text-xs">
    <summary className="cursor-pointer px-2 py-1.5"><TriangleAlert size={14} aria-hidden="true" className="mx-1 inline-block align-text-bottom"/>{summary}</summary>
    {problems
      ? <ProblemsPanel problems={problems} onFix={onFix} onGoto={onGoto} />
      : <p className="px-2 py-1" role="status">{summary}</p>}
  </details>;
}
