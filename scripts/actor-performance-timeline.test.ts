import assert from "node:assert/strict";
import { summarizeActorTimeline } from "./actor-performance-timeline.mjs";

const summary = summarizeActorTimeline({
  timeline: [
    { time: 0, start: 1, end: 3 },
    { time: 17, start: 18, end: 21 },
    { time: 67, start: 68, end: 71 },
    { time: 100, start: 101, end: 104 },
  ],
  ticks: [{ start: 25, end: 27 }, { start: 30, end: 31 }],
  commits: [{ commit: 18, duration: 4 }, { commit: 68, duration: 1 }],
  publications: [26, 70],
});
assert.deepEqual(summary.gaps.regular, {
  count: 1, withTick: 0, withReact: 0, withPublication: 0, maxTickMs: 0, maxReactMs: 0, maxViewportMs: 2,
});
assert.deepEqual(summary.gaps.stalled, {
  count: 1, withTick: 1, withReact: 1, withPublication: 1, maxTickMs: 3, maxReactMs: 4, maxViewportMs: 3,
});
assert.deepEqual(summary.gaps.delayed, {
  count: 1, withTick: 0, withReact: 1, withPublication: 1, maxTickMs: 0, maxReactMs: 1, maxViewportMs: 3,
});
