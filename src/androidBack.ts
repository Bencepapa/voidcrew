import { Capacitor } from "@capacitor/core";

/** The Android app's Back button: the game's Escape (what is open closes itself, else the menu comes up),
 *  and it leaves the app from the main menu's first page as the app starts. */
export function initAndroidBack() {
  if (!Capacitor.isNativePlatform()) return;
  void import("@capacitor/app").then(({ App }) => App.addListener("backButton", () => {
    if (document.querySelector(".main-menu:not([data-page]):not([data-begun])")) {
      void App.exitApp();
      return;
    }
    const target = document.activeElement ?? document.body;
    for (const type of ["keydown", "keyup"]) {
      target.dispatchEvent(new KeyboardEvent(type, { key: "Escape", code: "Escape", bubbles: true, cancelable: true }));
    }
  }));
}
