// Fun-fact formatting for a shared club-season link, shared between the
// in-play toast (GamePane) and the win screen's chain recap (GameResult).

import type { SharedLink } from "../types";

/** Human-readable "12 Aug 2003" from an ISO date; null-safe. */
export function formatFactDate(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

/** Compact "fun fact" line for a shared link, e.g. "41 matchday squads together
 *  at Arsenal · Premier League 2003-04 · first: 12 Aug 2003". Omits pieces that
 *  aren't known — gamesTogether can be 0 (same season, no shared squad) and
 *  competition/date are frequently unknown on the seed/fallback dataset. */
export function factLine(link: SharedLink): string {
  const parts: string[] = [];
  if (link.gamesTogether > 0) {
    parts.push(`${link.gamesTogether} matchday squad${link.gamesTogether === 1 ? "" : "s"} together at ${link.club}`);
  } else {
    parts.push(`Teammates at ${link.club}`);
  }
  const seasonBit = [link.competition, link.season].filter(Boolean).join(" ");
  if (seasonBit) parts.push(seasonBit);
  const date = formatFactDate(link.date);
  if (date) parts.push(`first: ${date}`);
  return parts.join(" · ");
}
