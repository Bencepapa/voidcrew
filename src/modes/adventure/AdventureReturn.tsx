import { anyUnsavedEdits } from "../../editor/mapStore";

// The way back from the editor to the adventure (see main.tsx).
export function AdventureReturn() {
  const back = () => {
    // (the page reloads: what isn't saved is gone)
    if (anyUnsavedEdits() && !window.confirm("Nem mentett módosítások elvesznek. Visszalépsz?")) return;
    const url = new URL(location.href);
    url.searchParams.delete("edit");
    location.assign(url);
  };
  return (
    <button type="button" onClick={back} className="fixed bottom-20 left-1/2 z-[100] -translate-x-1/2 rounded border border-amber-300 bg-black/80 px-3 py-1 text-sm text-amber-100">
      Vissza a kalandba
    </button>
  );
}