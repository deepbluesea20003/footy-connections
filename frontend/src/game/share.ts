// Share text + challenge-link building, shared between the win card and the
// daily-completed panel.

import type { Puzzle } from "../types";

/** The "challenge a friend" deep link for a specific pair puzzle. */
export function challengeUrl(puzzle: Pick<Puzzle, "player1" | "player2">): string {
  const p1 = encodeURIComponent(puzzle.player1.id);
  const p2 = encodeURIComponent(puzzle.player2.id);
  return `${window.location.origin}/#/game?p1=${p1}&p2=${p2}`;
}

export interface ShareOpts {
  puzzle: Puzzle;
  linksUsed: number;
  par: number;
  hintsUsed: number;
  gaveUp?: boolean;
  /** Current daily streak, shown as 🔥 when >= 2. */
  streak?: number;
}

export function buildShareText(opts: ShareOpts): string {
  const { puzzle, linksUsed, par, hintsUsed, gaveUp, streak } = opts;
  const isDaily = !!puzzle.daily;
  const head = isDaily ? `⚽ Footy Connections Daily #${puzzle.dailyNumber}` : "⚽ Footy Connections";

  const lines = [head];

  if (gaveUp) {
    lines.push(`${puzzle.player1.name} → ${puzzle.player2.name}`);
    lines.push("💀 gave up");
  } else {
    const over = Math.max(0, linksUsed - par);
    const grid = "🟩".repeat(Math.min(linksUsed, par)) + "🟨".repeat(over);
    const hints = hintsUsed > 0 ? ` ${"💡".repeat(hintsUsed)}` : "";
    lines.push(`${puzzle.player1.name} → ${puzzle.player2.name}`);
    lines.push(`${linksUsed} links (par ${par})`);
    lines.push(`${grid}${hints}`);
  }

  if (isDaily && streak && streak >= 2) {
    lines.push(`🔥${streak}`);
  }

  // Daily shares the site itself; a custom/free-play result shares a link to
  // replay the exact same pair, so a friend can be challenged to beat it.
  const url = isDaily ? window.location.origin : challengeUrl(puzzle);
  lines.push(url);

  return lines.join("\n");
}

/** Native share sheet on phones; clipboard elsewhere. Returns true if the
 *  clipboard fallback fired (so callers can show "Copied!" feedback). */
export async function shareOrCopy(text: string): Promise<boolean> {
  if (navigator.share) {
    try {
      await navigator.share({ text });
      return false;
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return false;
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
