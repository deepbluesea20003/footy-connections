// Lifetime stats + daily streak, recorded once per finished game (win or
// give-up, any mode). Idempotent per puzzleId via lastRecordedPuzzleId, so a
// re-render or remount never double-counts.

export type OverParBucket = "0" | "1" | "2" | "3plus";

export interface Stats {
  played: number;
  won: number;
  gaveUp: number;
  totalHints: number;
  overPar: Record<OverParBucket, number>;
  daily: { current: number; max: number; lastDailyNumber: number | null };
  lastRecordedPuzzleId: string | null;
}

const STATS_KEY = "fc.stats.v1";

function emptyStats(): Stats {
  return {
    played: 0,
    won: 0,
    gaveUp: 0,
    totalHints: 0,
    overPar: { "0": 0, "1": 0, "2": 0, "3plus": 0 },
    daily: { current: 0, max: 0, lastDailyNumber: null },
    lastRecordedPuzzleId: null,
  };
}

export function loadStats(): Stats {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (!raw) return emptyStats();
    const parsed = JSON.parse(raw);
    // Merge over defaults so older/partial shapes don't crash new code.
    return { ...emptyStats(), ...parsed, overPar: { ...emptyStats().overPar, ...parsed.overPar }, daily: { ...emptyStats().daily, ...parsed.daily } };
  } catch {
    return emptyStats();
  }
}

function saveStats(stats: Stats): void {
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    /* ignore */
  }
}

function overParBucket(diff: number): OverParBucket {
  if (diff <= 0) return "0";
  if (diff === 1) return "1";
  if (diff === 2) return "2";
  return "3plus";
}

export interface RecordResultOpts {
  puzzleId: string;
  won: boolean;
  gaveUp: boolean;
  linksUsed: number;
  par: number;
  hintsUsed: number;
  /** Only set for daily puzzles — drives the streak. */
  dailyNumber?: number;
}

/** Record a finished game exactly once per puzzleId. Returns the updated stats. */
export function recordResult(opts: RecordResultOpts): Stats {
  const stats = loadStats();
  if (stats.lastRecordedPuzzleId === opts.puzzleId) return stats; // already recorded

  stats.played += 1;
  stats.totalHints += opts.hintsUsed;
  if (opts.gaveUp) {
    stats.gaveUp += 1;
  } else if (opts.won) {
    stats.won += 1;
    stats.overPar[overParBucket(Math.max(0, opts.linksUsed - opts.par))] += 1;
  }

  if (opts.dailyNumber != null) {
    if (opts.gaveUp) {
      stats.daily.current = 0;
    } else if (opts.won) {
      stats.daily.current = stats.daily.lastDailyNumber === opts.dailyNumber - 1 ? stats.daily.current + 1 : 1;
      stats.daily.max = Math.max(stats.daily.max, stats.daily.current);
    }
    stats.daily.lastDailyNumber = opts.dailyNumber;
  }

  stats.lastRecordedPuzzleId = opts.puzzleId;
  saveStats(stats);
  return stats;
}
