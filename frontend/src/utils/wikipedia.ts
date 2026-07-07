// Best-effort Wikipedia bio lookup for the win screen's "From Wikipedia" cards.
// Talks directly to Wikipedia's public APIs (no backend involvement — these
// players aren't tied to a Wikidata id in this dataset, see utils/links.ts).
// Never throws into the UI: any failure (network, timeout, no hit) resolves null.

export interface WikiSummary {
  title: string;
  extract: string;
  url: string;
}

interface WikiLookupOpts {
  nationality?: string | null;
  birthYear?: number | null;
}

const CACHE_PREFIX = "fc.wiki.";
const TIMEOUT_MS = 4000;

function cacheKey(name: string): string {
  return `${CACHE_PREFIX}${name.toLowerCase()}`;
}

function readCache(name: string): WikiSummary | null | undefined {
  try {
    const raw = sessionStorage.getItem(cacheKey(name));
    if (raw == null) return undefined; // not cached yet
    return JSON.parse(raw) as WikiSummary | null;
  } catch {
    return undefined;
  }
}

function writeCache(name: string, value: WikiSummary | null): void {
  try {
    sessionStorage.setItem(cacheKey(name), JSON.stringify(value));
  } catch {
    /* storage full/unavailable — skip caching, not fatal */
  }
}

async function fetchJson(url: string, signal: AbortSignal): Promise<any | null> {
  try {
    const res = await fetch(url, { signal });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

/** Search Wikipedia for `name`, fetch the top hit's summary. Disambiguates a
 *  bit with "footballer" plus nationality/birth year in the search query when
 *  given, since common names collide (several "Pelé"s, several "David Silva"s). */
export async function wikiLookup(name: string, opts: WikiLookupOpts = {}): Promise<WikiSummary | null> {
  const cached = readCache(name);
  if (cached !== undefined) return cached;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const queryBits = [name, "footballer", opts.nationality, opts.birthYear ? String(opts.birthYear) : null].filter(
      Boolean
    );
    const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      queryBits.join(" ")
    )}&format=json&origin=*`;
    const searchRes = await fetchJson(searchUrl, controller.signal);
    const title: string | undefined = searchRes?.query?.search?.[0]?.title;
    if (!title) {
      writeCache(name, null);
      return null;
    }

    const summaryUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`;
    const summary = await fetchJson(summaryUrl, controller.signal);
    if (!summary?.extract || summary.type === "disambiguation") {
      writeCache(name, null);
      return null;
    }

    const result: WikiSummary = {
      title: summary.title ?? title,
      extract: summary.extract,
      url: summary.content_urls?.desktop?.page ?? `https://en.wikipedia.org/wiki/${encodeURIComponent(title)}`,
    };
    writeCache(name, result);
    return result;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
