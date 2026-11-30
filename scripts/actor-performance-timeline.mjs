// Attribute main-thread work between consecutive viewport callbacks. React's
// render duration does not include effects or browser work after the commit.
export function summarizeActorTimeline({ timeline, ticks, commits, publications }) {
  const gaps = { regular: summarize(), delayed: summarize(), stalled: summarize() };
  for (let index = 1; index < timeline.length; index++) {
    const previous = timeline[index - 1];
    const current = timeline[index];
    const gap = current.time - previous.time;
    const group = gap >= 40 ? gaps.stalled : gap >= 25 ? gaps.delayed : gaps.regular;
    const between = at => previous.start <= at && at < current.start;
    const tickMs = ticks.reduce((sum, tick) => sum + (between(tick.start) ? tick.end - tick.start : 0), 0);
    const renders = commits.filter(commit => between(commit.commit));
    const reactMs = renders.reduce((sum, commit) => sum + commit.duration, 0);
    group.count++;
    group.withTick += Number(ticks.some(tick => between(tick.start)));
    group.withReact += Number(renders.length > 0);
    group.withPublication += Number(publications.some(between));
    group.maxTickMs = Math.max(group.maxTickMs, tickMs);
    group.maxReactMs = Math.max(group.maxReactMs, reactMs);
    group.maxViewportMs = Math.max(group.maxViewportMs, previous.end - previous.start);
  }
  return { gaps, commits: commits.length, publications: publications.length };
}

function summarize() {
  return { count: 0, withTick: 0, withReact: 0, withPublication: 0, maxTickMs: 0, maxReactMs: 0, maxViewportMs: 0 };
}
