// Centralised persistence for the daily challenge — one entry per UTC date,
// so a completed daily can't be replayed for a fresh score and mode-switch
// logic (GameTab) can decide what to show on load.

export interface DailyRecord {
  dailyNumber: number;
  linksUsed: number;
  par: number;
  hintsUsed: number;
  gaveUp?: boolean;
}

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

function dailyKey(utcDate: string): string {
  return `fc.daily.${utcDate}`;
}

/** Today's completed daily, if any. */
export function getTodaysDaily(): DailyRecord | null {
  try {
    const raw = localStorage.getItem(dailyKey(todayUtc()));
    return raw ? (JSON.parse(raw) as DailyRecord) : null;
  } catch {
    return null;
  }
}

export function saveTodaysDaily(record: DailyRecord): void {
  try {
    localStorage.setItem(dailyKey(todayUtc()), JSON.stringify(record));
  } catch {
    /* ignore */
  }
}

/** Milliseconds until the next daily unlocks (UTC midnight). */
export function msUntilNextDaily(): number {
  const now = new Date();
  const nextMidnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  return Math.max(0, nextMidnight - now.getTime());
}

/** "HH:MM:SS" countdown string for a ms duration. */
export function formatCountdown(ms: number): string {
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return [h, m, s].map((n) => String(n).padStart(2, "0")).join(":");
}
