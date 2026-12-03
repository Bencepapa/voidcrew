// Bundled and live shared assets use the same monotonically increasing asset revision.
export const sharedRevisionWins = (remote: number | undefined, current: number | undefined) =>
  current === undefined || (remote ?? 0) > current;
