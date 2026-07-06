import type { ClubStint } from "../types/player.js";

/** Start year of a season label ("2016-17" -> 2016). NaN if unparseable. */
function startYear(season: string): number {
  return parseInt(String(season).slice(0, 4), 10);
}

/** [min, max] start-year span of a stint, or null if it has no parseable seasons. */
function span(stint: ClubStint): [number, number] | null {
  const years = stint.seasons.map(startYear).filter((y) => Number.isFinite(y));
  if (years.length === 0) return null;
  return [Math.min(...years), Math.max(...years)];
}

/**
 * Splits each club stint into separate contiguous spells. The importer folds
 * every appearance for a club into one stint, so a player who leaves and later
 * returns gets a single decade-wide block — Lukaku's 2011–13 Chelsea years and
 * his 2021-22 return became "Chelsea 2011–2021", which then swallowed his
 * permanent Everton/United/Inter moves as "loans" nested inside it.
 *
 * A stint is split at a season gap only when the player appeared for *another*
 * club during the gap (a genuine departure-and-return). Gaps with no
 * appearances anywhere (injury, missing seasons in the data) stay merged.
 * Unparseable season labels stick with whichever spell they sort into.
 */
export function splitReturnSpells(clubs: ClubStint[]): ClubStint[] {
  // How many stints cover each start-year — lets us ask "did he appear for a
  // different club in year y?" without pairwise set unions.
  const counts = new Map<number, number>();
  const yearSets = clubs.map((c) => {
    const s = new Set<number>();
    for (const season of c.seasons) {
      const y = startYear(season);
      if (Number.isFinite(y)) s.add(y);
    }
    for (const y of s) counts.set(y, (counts.get(y) ?? 0) + 1);
    return s;
  });

  const out: ClubStint[] = [];
  clubs.forEach((c, i) => {
    if (c.seasons.length === 0) {
      out.push(c);
      return;
    }
    const mine = yearSets[i];
    const elsewhere = (y: number) => (counts.get(y) ?? 0) - (mine.has(y) ? 1 : 0) > 0;

    const spells: string[][] = [];
    let current: string[] = [];
    let prevYear: number | null = null;
    for (const season of [...c.seasons].sort()) {
      const y = startYear(season);
      if (Number.isFinite(y) && prevYear !== null) {
        for (let gap = prevYear + 1; gap < y; gap++) {
          if (elsewhere(gap)) {
            spells.push(current);
            current = [];
            break;
          }
        }
      }
      current.push(season);
      if (Number.isFinite(y)) prevYear = y;
    }
    if (current.length > 0) spells.push(current);
    for (const seasons of spells) out.push({ ...c, seasons });
  });
  return out;
}

/**
 * Flags loan stints heuristically, in place. A stint is marked `loan` when its
 * entire year-span nests inside a *strictly wider* span at another club.
 *
 * Run this on `splitReturnSpells` output: with return spells split apart, a
 * stint can only nest inside another if the player appeared for both clubs in
 * the same season(s) — B/youth teams (Jong PSV inside a PSV run) and
 * mid-season loans where the parent club kept fielding him either side. Those
 * are the loans appearance data can actually support; a full-season loan with
 * no parent-club appearances is indistinguishable from a sale-and-return, so
 * it now displays as an honest sequence of spells instead of a guessed tag.
 *
 * Deliberately conservative: it needs a strictly-wider containing stint, so two
 * equal-length or merely adjacent stints never flag each other. Display-only —
 * it never changes the graph edges (loan appearances are real teammate links).
 */
export function markLoanStints(clubs: ClubStint[]): void {
  const spans = clubs.map(span);
  for (let i = 0; i < clubs.length; i++) {
    const s = spans[i];
    if (!s) continue;
    const [sMin, sMax] = s;
    const sWidth = sMax - sMin;
    for (let j = 0; j < clubs.length; j++) {
      if (j === i) continue;
      const p = spans[j];
      if (!p) continue;
      const [pMin, pMax] = p;
      // Parent must contain the candidate's span and be strictly wider.
      if (pMin <= sMin && pMax >= sMax && pMax - pMin > sWidth) {
        clubs[i].loan = true;
        break;
      }
    }
  }
}
