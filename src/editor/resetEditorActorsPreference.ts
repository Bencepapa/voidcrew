const STORAGE_KEY = "voidcrew-reset-editor-actors";

export function readResetEditorActors(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

export function saveResetEditorActors(value: boolean): void {
  try {
    localStorage.setItem(STORAGE_KEY, String(value));
  } catch {
    // The preference still applies for this session.
  }
}
