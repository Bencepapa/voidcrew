import MiniSearch from "minisearch";
import { normalizeSearch } from "./normalizeSearch";
import type { SearchTarget } from "./targets";

export function buildSearchIndex(targets: readonly SearchTarget[], titleFor: (target: SearchTarget) => string, alternateTitleFor?: (target: SearchTarget) => string) {
  const byId = new Map(targets.map(target => [target.id, target]));
  const exactPhrases = new Map<string, Set<string>>();
  const index = new MiniSearch({
    fields: ["title", "synonyms", "oldIds", "keywords"],
    searchOptions: {
      prefix: true,
      fuzzy: (term: string) => term.length >= 4 ? 0.2 : false,
      boost: { title: 8, synonyms: 4, oldIds: 2, keywords: 1 },
    },
  });
  const documents = (list: readonly SearchTarget[]) => list.map(target => {
    const title = normalizeSearch(titleFor(target));
    const synonyms = target.synonyms.map(normalizeSearch);
    const alternateTitle = normalizeSearch(alternateTitleFor?.(target) ?? "");
    return {
      target, title, synonyms, alternateTitle,
      document: {
        id: target.id,
        title: [title, alternateTitle].filter(Boolean).join(" "),
        synonyms: synonyms.join(" "),
        oldIds: normalizeSearch(target.oldIds?.join(" ") ?? ""),
        keywords: normalizeSearch(target.keywords.join(" ")),
      },
    };
  });
  const rememberPhrases = ({ target, title, synonyms, alternateTitle }: ReturnType<typeof documents>[number]) => {
    for (const phrase of [title, alternateTitle, ...synonyms]) {
      if (!phrase) continue;
      const matches = exactPhrases.get(phrase) ?? new Set<string>();
      matches.add(target.id);
      exactPhrases.set(phrase, matches);
    }
  };
  const addAll = (list: readonly SearchTarget[]) => {
    const rows = documents(list);
    index.addAll(rows.map(row => row.document));
    for (const row of rows) rememberPhrases(row);
    return rows;
  };
  addAll(targets);
  const phrasesById = new Map<string, string[]>();
  let assetIds: string[] = [];
  return {
    replaceAssets(assets: readonly SearchTarget[]) {
      index.discardAll(assetIds);
      for (const id of assetIds) {
        byId.delete(id);
        for (const phrase of phrasesById.get(id) ?? []) {
          const matches = exactPhrases.get(phrase);
          matches?.delete(id);
          if (matches && !matches.size) exactPhrases.delete(phrase);
        }
      }
      assetIds = assets.map(target => target.id);
      const rows = addAll(assets);
      for (const row of rows) {
        byId.set(row.target.id, row.target);
        phrasesById.set(row.target.id, [row.title, row.alternateTitle, ...row.synonyms].filter(Boolean));
      }
    },
    query(query: string, world?: SearchTarget["world"]): SearchTarget[] {
      const phrase = normalizeSearch(query);
      const exact = exactPhrases.get(phrase);
      const results = index.search(phrase, {
        boostDocument: (id: string | number) => world && byId.get(String(id))?.world === world ? 1.1 : 1,
      });
      // A complete title or alias is more useful than a fuzzy or prefix-only hit.
      if (exact) results.sort((a, b) => Number(exact.has(String(b.id))) - Number(exact.has(String(a.id))));
      const ids = new Set(results.map(result => String(result.id)));
      const exactOnly = [...(exact ?? [])].filter(id => !ids.has(id));
      return [...exactOnly, ...ids].map(id => byId.get(id)!);
    },
  };
}
