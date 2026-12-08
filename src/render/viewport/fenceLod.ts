import { Group } from "three";

declare global {
  interface Window {
    __voidcrewOldFenceLod?: boolean;
  }
}

const browser = typeof window === "undefined" ? undefined : window;
const param = browser ? new URLSearchParams(browser.location.search).get("oldFenceLod") : null;
if (browser && param === "1") browser.__voidcrewOldFenceLod = true;

// Keep both versions only when a profiling URL opts in (?oldFenceLod=0|1): otherwise development builds
// the same tree as the release (one version, no switching wrapper for renderer.render to walk)
export const BUILD_OLD_FENCE_LOD = !!browser && param !== null;

export class FenceLodVariant extends Group {
  private old: boolean;
  private enabled = true;

  constructor(old = false) {
    super();
    this.old = old;
    Object.defineProperty(this, "visible", {
      get: () => this.enabled && (browser?.__voidcrewOldFenceLod === true) === this.old,
      set: (value: boolean) => { this.enabled = value; },
      configurable: true,
    });
  }

  override copy(source: this, recursive?: boolean): this {
    super.copy(source, recursive);
    this.old = source.old;
    this.enabled = source.enabled;
    return this;
  }
}
