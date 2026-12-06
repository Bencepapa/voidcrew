import { useStoryCaption } from "../game/story/storyRuntime";

// A short white caption in the game view that fades away, like the map's title (MapTitle): a story's party notices.
const SHOWN_MS = 3600;

export function StoryCaption() {
  const caption = useStoryCaption();
  if (!caption) return null;
  return (
    <div
      key={caption.id}
      aria-live="polite"
      className="pointer-events-none absolute inset-x-0 top-[18%] z-30 text-center"
      style={{ animation: `map-title ${SHOWN_MS}ms ease-in-out forwards` }}
    >
      <span className="px-4 text-2xl tracking-widest text-white" style={{ textShadow: "0 2px 8px #000, 0 0 2px #000" }}>
        {caption.text}
      </span>
    </div>
  );
}
