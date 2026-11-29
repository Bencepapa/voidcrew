import { memo, type MouseEvent } from "react";
import { CATEGORY_COLORS, type Category } from "../editor/categoryColors";
import { SPEAKER_PATH, WAVES_PATH } from "../render/soundGlyph";

interface MarkerProps {
  category: Category;
  index: number;
  x: number;
  y: number;
  facing?: number;
  onActivate?: (event: MouseEvent<SVGGElement>, category: Category, index: number, alt: boolean) => void;
}

export const MinimapMarker = memo(function MinimapMarker({ category, index, x, y, facing, onActivate }: MarkerProps) {
  const color = CATEGORY_COLORS[category];
  return (
    <g transform={`translate(${x} ${y})`} pointerEvents={onActivate ? "auto" : "none"}
      onClick={event => onActivate?.(event, category, index, false)}
      onContextMenu={event => onActivate?.(event, category, index, true)}>
      <circle r={0.27} fill="transparent" />
      <g fill={color} stroke="#151515" strokeWidth={0.045}>
        {category === "sound" ? <g transform="scale(0.2)" strokeWidth={0.22}>
          <path d={SPEAKER_PATH} />
          <path d={WAVES_PATH} fill="none" stroke={color} strokeWidth={0.2} strokeLinecap="round" />
        </g> : category === "prop" ? <rect x={-0.14} y={-0.14} width={0.28} height={0.28} />
          : category === "decal" ? <path d="M -0.15 0 L 0.15 0" stroke={color} strokeWidth={0.1} />
          : category === "item" || category === "exit" || category === "chanceWall" ? <path d="M 0 -0.19 L 0.17 0 L 0 0.19 L -0.17 0 Z" />
          : <circle r={0.13} />}
        {facing !== undefined && <path transform={`rotate(${facing})`} d="M 0 0 L 0 -0.3" stroke={color} strokeWidth={0.08} />}
      </g>
    </g>
  );
});
