import type { Key } from "../i18n";
import type { SearchTarget } from "./targets";

function file(id: string, titleKey: Key, ...synonyms: string[]): SearchTarget {
  return { id: `file.${id}`, kind: "fileMenu", titleKey, synonyms, keywords: ["fájl", "file"] };
}

function manager(id: string, titleKey: Key, ...synonyms: string[]): SearchTarget {
  return { id: `mapManager.${id}`, kind: "mapManager", titleKey, synonyms, keywords: ["pályakezelő", "map manager"] };
}

function mounted(id: string, titleKey: Key): SearchTarget {
  return { id, kind: "mapManager", titleKey, synonyms: [], keywords: [], whenMounted: true };
}

export const MAP_MANAGER_TARGETS: readonly SearchTarget[] = [
  file("menu", "floatBar.fileMenu", "fájl menü", "file menu"),
  file("new", "editorBar.newMap", "új pálya", "new map"),
  file("maps", "mapManager.menu", "pályakezelő", "map manager", "open map", "ctrl+o"),
  file("save", "editorShell.scSave", "mentés", "save", "ctrl+s"),
  file("saveAs", "editorBar.saveAs", "másolat", "save as", "copy"),
  file("download", "mapManager.download", "export", "json"),
  file("properties", "floatBar.mapProperties", "pályabeállítások", "map settings"),
  file("exit", "editorBar.exitEditor", "exit editor", "kilépés"),
  file("assets", "assetManager.title", "asset manager", "eszközkezelő"),
  manager("close", "mapManager.close", "close maps"),
  manager("filter", "mapManager.filter", "find map", "keresés"),
  manager("refresh", "mapManager.refresh", "refresh maps", "újratöltés"),
  manager("account", "mapManager.account", "bejelentkezés", "kijelentkezés", "sign in", "sign out"),
  manager("group", "mapDialog.place", "map group", "pályacsoport"),
  manager("openRow", "mapManager.openRow", "open map", "pálya megnyitása"),
  manager("rename", "mapDialog.rename", "rename map", "pálya átnevezése", "move map", "áthelyezés"),
  manager("delete", "mapManager.delete", "delete map", "remove map", "pálya törlése"),
  manager("deleted", "mapManager.deleted", "deleted maps", "trash", "törölt pályák", "kuka"),
  manager("restore", "mapManager.restore", "restore map", "undelete", "pálya visszaállítása"),
  manager("save", "editorShell.scSave", "publish map", "közzététel", "shared save", "megosztott mentés"),
  manager("saveAs", "editorBar.saveAs", "publish copy", "megosztott másolat"),
  mounted("mapManager.email", "editorShell.shared.email"),
  mounted("mapManager.password", "editorShell.shared.password"),
  mounted("mapManager.remember", "editorShell.shared.staySignedIn"),
  mounted("mapManager.signInSubmit", "editorShell.shared.logIn"),
  mounted("mapManager.renamePlace", "mapDialog.place"),
  mounted("mapManager.renameName", "mapDialog.name"),
  mounted("mapManager.renameCancel", "dialog.cancel"),
  mounted("mapManager.renameSubmit", "mapDialog.rename"),
  mounted("mapManager.publishWithAssets", "editorShell.shared.publishWithAssets"),
  mounted("mapManager.confirmClose", "dialog.close"),
  mounted("mapManager.confirmYes", "dialog.yes"),
  mounted("mapManager.confirmNo", "dialog.no"),
  mounted("mapManager.confirmDelete", "mapManager.delete"),
  mounted("mapManager.confirmRestore", "mapManager.restore"),
  mounted("mapForm.close", "dialog.close"),
  mounted("mapForm.cancel", "dialog.cancel"),
  mounted("mapForm.world", "mapDialog.world"),
  mounted("mapForm.place", "mapDialog.place"),
  mounted("mapForm.name", "mapDialog.name"),
  mounted("mapForm.width", "mapDialog.width"),
  mounted("mapForm.height", "mapDialog.height"),
  mounted("mapForm.create", "mapDialog.submit.new"),
  mounted("mapForm.saveCopy", "mapDialog.submit.saveAs"),
];
