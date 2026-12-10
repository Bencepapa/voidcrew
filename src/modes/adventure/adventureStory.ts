import { useEffect, useRef } from "react";
import { resetStageSun, stageMoves } from "../../game/story/sceneStage";
import { StoryEngine, type Effect } from "../../game/story/storyEngine";
import { storyLocationEvents } from "../../game/story/storyEvents";
import { sceneBeatTimes } from "../../game/story/storyScene";
import type { GameMap, Vec2 } from "../../game/types";
import { useStorySources } from "../../story/load";

export function useAdventureStory(map: GameMap, cell: Vec2, showText: (text: string) => void) {
  const { built } = useStorySources(map.world);
  const visit = useRef<((map: GameMap, cell: Vec2) => void) | undefined>(undefined);

  useEffect(() => {
    resetStageSun();
    return resetStageSun;
  }, [map.id]);

  useEffect(() => {
    if (!built) return;
    const engine = new StoryEngine(built.bundle, { has: () => 0, party: () => false });
    const timers = new Set<number>();
    let previous: ReturnType<typeof storyLocationEvents>["location"] | undefined;

    function apply(effects: Effect[]) {
      let closeWindow = false;
      for (const effect of effects) {
        if (effect.kind === "sun") {
          stageMoves([{ k: "sun", amount: effect.amount, ms: effect.ms }], performance.now());
        } else if (effect.kind === "text") {
          showText(effect.text);
        } else if (effect.kind === "window") {
          closeWindow = true;
          if (!effect.scene) continue;
          const times = sceneBeatTimes(effect.scene);
          for (const [i, beat] of effect.scene.entries()) {
            if (beat.k !== "sun") continue;
            if (times[i] === 0) stageMoves([beat], performance.now());
            else {
              const timer = window.setTimeout(() => {
                timers.delete(timer);
                stageMoves([beat], performance.now());
              }, times[i]);
              timers.add(timer);
            }
          }
        }
      }
      if (closeWindow) apply(engine.endDialogue());
    }

    apply(engine.startCampaign());
    visit.current = (currentMap, currentCell) => {
      const entry = storyLocationEvents(previous, currentMap, currentCell, location.search);
      previous = entry.location;
      if (entry.mapEntered) apply(engine.dispatch("map_entered", entry.mapEntered));
      if (entry.areaEntered) apply(engine.dispatch("area_entered", entry.areaEntered));
    };
    return () => {
      visit.current = undefined;
      for (const timer of timers) window.clearTimeout(timer);
    };
  }, [built, map.id, showText]);

  useEffect(() => { visit.current?.(map, cell); }, [built, map, cell, showText]);
}
