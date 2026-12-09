import assert from "node:assert/strict";
import { mapRearStrength, mapReverbGain } from "./mapAudioMix";
import { DEFAULT_REAR_STRENGTH } from "./rear";
import { DEFAULT_REVERB_AMOUNT, masterSend } from "./roomMix";

assert.equal(mapRearStrength(0.75), 0.75);
assert.equal(mapRearStrength(DEFAULT_REAR_STRENGTH, 0.75), 0.75);
assert.equal(mapRearStrength(0.25, 0.75), 0.375);
assert.equal(mapRearStrength(1, 0), 0);
assert.equal(mapReverbGain(0.75, true), masterSend(0.75));
assert.equal(mapReverbGain(DEFAULT_REVERB_AMOUNT, true, 0.3), 0.5);
assert.equal(mapReverbGain(0.3, true, 0.3), 0.25);
assert.equal(mapReverbGain(0.75, true, 0), 0);
assert.equal(mapReverbGain(0.75, false, 0.9), 0);
