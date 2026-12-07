import { Group } from "three";

declare global {
  interface Window {
    __voidcrewOldFenceLod?: boolean;
  }
}

const browser = typeof window === "undefined" ? undefined : window;
const param = browser ? new URLSearchParams(browser.location.search).get("oldFenceLod") : null;
if (browser && param === "1") browser.__voidcrewOldFenceLod = true;

// Keep both versions available in development or when a profiling URL opts in.
export const BUILD_OLD_FENCE_LOD = !!browser && (param !== null || !!import.meta.env?.DEV);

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
