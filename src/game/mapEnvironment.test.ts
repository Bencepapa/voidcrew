import assert from "node:assert/strict";
import { attachmentContext, dayPhase } from "./mapEnvironment";

const flags = new Set(["ripe"]);
assert.equal(dayPhase({}), "day");
for (const timeOfDay of ["day", "dusk", "night"] as const) {
  assert.equal(dayPhase({ timeOfDay }), timeOfDay);
}
assert.deepEqual(attachmentContext({}, flags), { time: "day", rain: false, snow: false, flags });
assert.deepEqual(attachmentContext({ timeOfDay: "night", weather: { type: "rain" } }, flags),
  { time: "night", rain: true, snow: false, flags });
assert.deepEqual(attachmentContext({ timeOfDay: "dusk", weather: { type: "snow", indoors: false } }, flags),
  { time: "dusk", rain: false, snow: true, flags });
for (const type of ["rain", "snow"] as const) {
  assert.deepEqual(attachmentContext({ weather: { type, indoors: true } }, flags),
    { time: "day", rain: false, snow: false, flags });
}
