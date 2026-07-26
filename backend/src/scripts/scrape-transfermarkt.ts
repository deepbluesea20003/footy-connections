/**
 * Extends the dataset with lineups the open Transfermarkt CSVs don't cover —
 * lower tiers (English EFL etc.) and, above all, HISTORICAL depth: pre-2012
 * big-5 seasons the published CSVs stop short of — by scraping matchday lineups
 * directly from Transfermarkt.
 *
 * Identity fusion goes through reep, exactly like import-transfermarkt.ts. Both
 * scripts read Transfermarkt's own numeric ids, but those are canonicalized via
 * `canonicalId(reep, "transfermarkt", tmId)` before they touch `players` /
 * `game_lineups` — yielding a shared `reep_…` id when reep knows the player (so
 * the same person collapses to one node across CSV import + scrape) or a
 * `tr:<tmId>` fallback otherwise. Writing bare numeric ids here (as an earlier
 * version did) created DISJOINT nodes that never linked to a player's modern
 * self, so we must mirror the importer's canonicalization. If the reep tables
 * are absent we warn and fall back to canonicalId's `tr:` prefix — never a bare
 * numeric id.
 *
 * Edge basis stays co-appearance: two players named in the same club's matchday
 * squad for a game. For each competition+season it reads the fixtures page for
 * match ids, then each match's lineup page for the squads.
 *
 * Scraped `games`/`game_lineups` share the raw TM match-id space with the CSV
 * import, so `ON CONFLICT (id) DO NOTHING` de-dupes cleanly. Scraped games are
 * stamped `source = 'tm-scrape'` (the CSV importer uses 'tm') so the two are
 * distinguishable.
 *
 * Polite + resumable: rate-limited, and matches already in `games` are skipped,
 * so it can be killed and re-run. Scraping is heavy and ToS-grey — run it as a
 * background job, not casually.
 *
 * Config (env): TM_SCRAPE_COMPS (default EFL: GB2,GB3,GB4), TM_SCRAPE_SEASONS
 * (e.g. "2021-2023" or "2023"), TM_SCRAPE_DELAY_MS, TM_SCRAPE_MATCH_LIMIT.
 *
 * Block handling — Transfermarkt blocks datacenter IPs (GitHub/cloud) hard but
 * tolerates a polite residential IP. On a 403/429 the fetch backs off with
 * escalating pauses; after TM_SCRAPE_BAIL_AFTER consecutive blocked URLs it
 * assumes the IP is throttled and exits cleanly so a wrapper can cool down and
 * resume later (scrape-local.sh does exactly this). TM_SCRAPE_PROXY optionally
 * routes every request through a proxy — the only real way to "rotate IPs" is a
 * paid rotating-residential-proxy gateway; free VPN/Tor exit IPs are datacenter
 * IPs and get blocked just like the cloud.
 *
 * Run: DATABASE_URL=... npm run scrape:tm --workspace=backend
 */
import { Pool, type Client } from "pg";
import { loadReepMaps, canonicalId, type ReepMaps } from "../db/reep.js";

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  console.error("DATABASE_URL is required");
  process.exit(1);
}

const BASE = "https://www.transfermarkt.com";
const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36";
const COMPS = (process.env.TM_SCRAPE_COMPS ?? "GB2,GB3,GB4").split(",").map((s) => s.trim());
const DELAY_MS = Number(process.env.TM_SCRAPE_DELAY_MS ?? 2500);
const MATCH_LIMIT = Number(process.env.TM_SCRAPE_MATCH_LIMIT ?? Infinity);

// Block handling (see header). Escalating backoff on 403/429, then bail the run.
const PROXY = process.env.TM_SCRAPE_PROXY;                                    // optional proxy URL
const BLOCK_BASE_MS = Number(process.env.TM_SCRAPE_BLOCK_BACKOFF_MS ?? 30000); // first pause on a block
const BLOCK_MAX_MS = Number(process.env.TM_SCRAPE_MAX_BACKOFF_MS ?? 900000);   // per-attempt cap (15 min)
const BLOCK_ATTEMPTS = Number(process.env.TM_SCRAPE_BLOCK_ATTEMPTS ?? 5);      // retries before giving up a URL
const BAIL_AFTER = Number(process.env.TM_SCRAPE_BAIL_AFTER ?? 12);            // consecutive blocked URLs → exit
let consecutiveBlocks = 0;                                                     // reset on any successful fetch
let bailed = false;                                                           // set when we give up this pass

/** Route every request through a proxy if TM_SCRAPE_PROXY is set (undici is
 *  imported lazily so it's only needed when a proxy is actually used). */
async function setupProxy(): Promise<void> {
  if (!PROXY) return;
  // `as string` keeps tsc from statically resolving undici — it's only needed at
  // runtime when a proxy is actually configured (run `npm i` to install it).
  const { ProxyAgent, setGlobalDispatcher } = await import("undici" as string);
  setGlobalDispatcher(new ProxyAgent(PROXY));
  console.log(`[${ts()}] routing requests through proxy`);
}

function seasons(): number[] {
  const spec = process.env.TM_SCRAPE_SEASONS ?? "2023";
  if (spec.includes("-")) {
    const [a, b] = spec.split("-").map((n) => parseInt(n, 10));
    return Array.from({ length: b - a + 1 }, (_, i) => a + i);
  }
  return [parseInt(spec, 10)];
}

const ts = () => new Date().toISOString().slice(11, 19);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** reep maps (canonical identity), loaded if load-reep.ts has run; else null.
 *  Mirrors import-transfermarkt.ts so scraped players fuse with CSV-imported
 *  ones instead of forming disjoint nodes.
 *
 *  Only a genuinely-missing reep table ("undefined_table", 42P01) may fall back
 *  to source-prefixed ids. Transient DB errors retry and then THROW: proceeding
 *  unfused would silently mint disjoint tr: nodes for every player. */
async function tryLoadReep(client: Client): Promise<ReepMaps | null> {
  for (let attempt = 1; ; attempt++) {
    try {
      const maps = await loadReepMaps(client);
      console.log(`[${ts()}] reep: ${maps.toReep.size.toLocaleString()} id mappings loaded`);
      return maps;
    } catch (e) {
      if ((e as { code?: string }).code === "42P01") {
        console.warn(`[${ts()}] reep tables not found — using source-prefixed ids (run load:reep first to fuse sources)`);
        return null;
      }
      if (attempt >= 3) throw e;
      console.warn(`[${ts()}] reep load failed (${(e as Error).message}) — retrying`);
      await sleep(2000 * attempt);
    }
  }
}
const titleize = (slug: string) =>
  slug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()).trim();

async function fetchHtml(url: string): Promise<string | null> {
  for (let attempt = 1; ; attempt++) {
    let res: Response;
    try {
      res = await fetch(url, { headers: { "User-Agent": UA, Referer: `${BASE}/` } });
    } catch (e) {
      // Network error — brief retries, then give up this URL (not a block).
      if (attempt >= 3) {
        console.warn(`[${ts()}]   fetch failed ${url}: ${(e as Error).message}`);
        return null;
      }
      await sleep(DELAY_MS * attempt * 2);
      continue;
    }

    if (res.status === 404) { consecutiveBlocks = 0; return null; }
    if (res.ok) { consecutiveBlocks = 0; return await res.text(); }

    if (res.status !== 403 && res.status !== 429) {
      // Transient server error — brief retries, then skip.
      if (attempt >= 3) { console.warn(`[${ts()}]   HTTP ${res.status} ${url} — skipping`); return null; }
      await sleep(DELAY_MS * attempt * 2);
      continue;
    }

    // Blocked/throttled. Escalating backoff, then give up this URL. Track a run
    // of blocked URLs so a sustained IP block bails the whole pass to cool down.
    if (attempt >= BLOCK_ATTEMPTS) {
      consecutiveBlocks++;
      if (consecutiveBlocks >= BAIL_AFTER) {
        bailed = true;
        console.error(`[${ts()}] sustained ${res.status} block (${consecutiveBlocks} URLs in a row) — bailing this pass to cool down`);
      } else {
        console.warn(`[${ts()}]   still ${res.status} after ${attempt} tries: ${url} — skipping (${consecutiveBlocks} blocked in a row)`);
      }
      return null;
    }
    const wait = Math.min(BLOCK_BASE_MS * 2 ** (attempt - 1), BLOCK_MAX_MS);
    console.warn(`[${ts()}]   ${res.status} ${url} — backoff ${Math.round(wait / 1000)}s (try ${attempt})`);
    await sleep(wait);
  }
}

interface Fixture { matchId: string; homeName: string; awayName: string }

/** Match ids (+ club name slugs) for a competition season from its fixtures page. */
function parseFixtures(html: string): Fixture[] {
  const seen = new Map<string, Fixture>();
  const re = /href="\/([a-z0-9-]+)_([a-z0-9-]+)\/index\/spielbericht\/(\d+)"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    if (!seen.has(m[3])) seen.set(m[3], { matchId: m[3], homeName: titleize(m[1]), awayName: titleize(m[2]) });
  }
  return [...seen.values()];
}

interface LineupRow { clubId: string; playerId: string; name: string; imageUrl: string | null; type: string }
interface Lineup { homeClubId: string; awayClubId: string; rows: LineupRow[] }

/** Parse a match lineup page. The page is four sections in order — home
 *  starting, away starting, home subs, away subs — each preceded by its
 *  `/verein/{id}` and a "Starting Line-Up"/"Substitutes" header. */
function parseLineup(html: string): Lineup | null {
  const anchorRe = /\/verein\/(\d+)[\s\S]{0,600}?(Starting Line-?Up|Substitutes)/gi;
  const anchors: { pos: number; clubId: string; type: string }[] = [];
  let a: RegExpExecArray | null;
  while ((a = anchorRe.exec(html))) {
    anchors.push({ pos: a.index, clubId: a[1], type: /sub/i.test(a[2]) ? "substitutes" : "starting" });
  }
  if (anchors.length < 2) return null;

  const rows: LineupRow[] = [];
  const playerRe = /\/([a-z0-9-]+)\/profil\/spieler\/(\d+)/g;
  for (let i = 0; i < anchors.length; i++) {
    const start = anchors[i].pos;
    const end = i + 1 < anchors.length ? anchors[i + 1].pos : html.length;
    const cap = anchors[i].type === "starting" ? 11 : 14; // bound against trailing links
    const section = html.slice(start, end);
    playerRe.lastIndex = 0;
    let p: RegExpExecArray | null;
    const seen = new Set<string>();
    while ((p = playerRe.exec(section)) && seen.size < cap) {
      if (seen.has(p[2])) continue;
      seen.add(p[2]);
      // Photo, if present in the next bit of markup after the link.
      const img = /<img[^>]+src="(https:\/\/img\.a\.transfermarkt[^"]+)"/.exec(section.slice(p.index, p.index + 300));
      rows.push({ clubId: anchors[i].clubId, playerId: p[2], name: titleize(p[1]), imageUrl: img?.[1] ?? null, type: anchors[i].type });
    }
  }
  if (rows.length === 0) return null;
  const homeClubId = anchors[0].clubId;
  const awayClubId = anchors.find((x) => x.clubId !== homeClubId)?.clubId ?? homeClubId;
  return { homeClubId, awayClubId, rows };
}

async function main() {
  await setupProxy();
  // Pool, not Client: Neon resets long-lived idle sockets, and an unhandled
  // 'error' on a bare Client kills the whole pass (this silently skipped whole
  // leagues). The pool discards the dead connection and opens a fresh one.
  const pool = new Pool({ connectionString: DATABASE_URL, ssl: { rejectUnauthorized: false }, max: 1 });
  pool.on("error", (e) => console.warn(`[${ts()}] pg pool: ${e.message} (recovering)`));
  /** pool.query with brief retries — rides out transient connection resets.
   *  Every statement here is safe to re-run: the lineup INSERT is preceded by a
   *  per-game DELETE, the rest are ON CONFLICT DO NOTHING / SELECT / UPDATE. */
  async function q(text: string, params?: unknown[]) {
    for (let attempt = 1; ; attempt++) {
      try {
        return await pool.query(text, params);
      } catch (e) {
        if (attempt >= 3) throw e;
        console.warn(`[${ts()}]   db query failed (${(e as Error).message}) — retrying`);
        await sleep(2000 * attempt);
      }
    }
  }
  console.log(`[${ts()}] scraping comps ${COMPS.join(",")} seasons ${seasons().join(",")}`);

  // Only .query is used, and q()/pool provide it — the cast keeps reep.ts's
  // signature (shared with the Client-based importers) untouched.
  const reep = await tryLoadReep(pool as unknown as Client);
  const canon = (tmId: string) => canonicalId(reep, "transfermarkt", tmId);

  let scraped = 0;
  for (const comp of COMPS) {
    if (bailed) break;
    for (const season of seasons()) {
      if (bailed) break;
      const fixturesUrl = `${BASE}/-/gesamtspielplan/wettbewerb/${comp}/saison_id/${season}`;
      const fxHtml = await fetchHtml(fixturesUrl);
      await sleep(DELAY_MS);
      if (!fxHtml) {
        console.warn(`[${ts()}] ${comp} ${season}: no fixtures page`);
        continue;
      }
      const fixtures = parseFixtures(fxHtml);
      console.log(`[${ts()}] ${comp} ${season}: ${fixtures.length} matches`);

      for (const fx of fixtures) {
        if (scraped >= MATCH_LIMIT || bailed) break;
        const { rows: exists } = await q("SELECT 1 FROM games WHERE id = $1", [fx.matchId]);
        if (exists.length) continue;

        const luHtml = await fetchHtml(`${BASE}/-/aufstellung/spielbericht/${fx.matchId}`);
        await sleep(DELAY_MS);
        const lineup = luHtml && parseLineup(luHtml);
        if (!lineup) continue;

        // The game row is inserted LAST: the exists-check above keys resumability
        // on it, so a death mid-game must leave no game row. Clear any lineups a
        // previous partial write left behind, then rebuild them.
        await q(`DELETE FROM game_lineups WHERE game_id = $1`, [fx.matchId]);
        // clubs (names from fixtures slug; don't overwrite proper CSV names)
        await q(
          `INSERT INTO clubs (id, name) VALUES ($1,$2),($3,$4) ON CONFLICT (id) DO NOTHING`,
          [lineup.homeClubId, fx.homeName, lineup.awayClubId, fx.awayName]
        );
        // players + lineups — canonicalize the raw TM id through reep so scraped
        // players fuse with their CSV selves (ON CONFLICT keeps richer CSV rows).
        for (const r of lineup.rows) {
          const pid = canon(r.playerId);
          await q(
            `INSERT INTO players (id, name, image_url) VALUES ($1,$2,$3) ON CONFLICT (id) DO NOTHING`,
            [pid, r.name, r.imageUrl]
          );
          await q(
            `INSERT INTO game_lineups (game_id, club_id, player_id, type) VALUES ($1,$2,$3,$4)`,
            [fx.matchId, r.clubId, pid, r.type]
          );
        }
        // game row last — its presence marks the whole game as durably scraped.
        await q(
          `INSERT INTO games (id, competition_id, season, home_club_id, away_club_id, home_club_name, away_club_name, source)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (id) DO NOTHING`,
          [fx.matchId, comp, String(season), lineup.homeClubId, lineup.awayClubId, fx.homeName, fx.awayName, "tm-scrape"]
        );
        scraped++;
        if (scraped % 25 === 0) console.log(`[${ts()}]   scraped ${scraped} matches…`);
      }
      if (scraped >= MATCH_LIMIT) break;
    }
    if (scraped >= MATCH_LIMIT) break;
  }

  // Give freshly-scraped players a (zero) popularity so search ranks them last.
  await q(`UPDATE players SET popularity = ln(1 + COALESCE(market_value,0)) WHERE popularity IS NULL`);
  console.log(`[${ts()}] ${bailed ? "BAILED (blocked)" : "DONE"} — scraped ${scraped} matches this pass`);
  await pool.end();
  // Exit 3 on a block so a wrapper can tell "TM blocked me" apart from a clean
  // finish (exit 0) and alert/cool down accordingly.
  if (bailed) process.exitCode = 3;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
