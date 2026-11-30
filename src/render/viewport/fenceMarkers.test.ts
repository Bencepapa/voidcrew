import assert from "node:assert/strict";
import { Group } from "three";
import { createFenceMarkers } from "./fenceMarkers";

const context = { strokeRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {} };
const previousDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
Object.defineProperty(globalThis, "document", {
  configurable: true,
  value: { createElement: () => ({ getContext: () => context }) },
});

try {
  const editModeRef = { current: false };
  const sync = createFenceMarkers({ geometries: [], reliefDepth: 0, editModeRef });
  const markerOwner = (index: number) => {
    const owner = new Group();
    const marker = new Group();
    marker.name = "fenceMarker";
    owner.add(marker);
    sync.syncFenceMarker(index, owner);
    return { marker, owner };
  };
  const first = markerOwner(1);
  assert.equal(first.marker.parent, null);
  let parentChecks = 0;
  let parent = first.marker.parent;
  Object.defineProperty(first.marker, "parent", {
    get: () => { parentChecks++; return parent; },
    set: (next) => { parent = next; },
  });
  markerOwner(2);
  sync.syncFenceMarkers();
  assert.equal(parentChecks, 0, "Adding a fence or drawing in the same mode must not scan previous markers");
  editModeRef.current = true;
  sync.syncFenceMarkers();
  assert.equal(first.marker.parent, first.owner);
  const replacement = markerOwner(1);
  assert.equal(replacement.marker.parent, replacement.owner);
  editModeRef.current = false;
  sync.syncFenceMarkers();
  assert.equal(replacement.marker.parent, null);
  sync.clear();
  editModeRef.current = true;
  sync.syncFenceMarkers();
  assert.equal(replacement.marker.parent, null);
  sync.dispose();
} finally {
  if (previousDocument) Object.defineProperty(globalThis, "document", previousDocument);
  else Reflect.deleteProperty(globalThis, "document");
}
