import { useEffect, useState } from "react";
import type { DailyRecord } from "../../game/daily";
import { formatCountdown, msUntilNextDaily } from "../../game/daily";
import { buildShareText, shareOrCopy } from "../../game/share";
import type { Puzzle } from "../../types";
import { Button } from "../ui/Button";

interface Props {
  record: DailyRecord;
  /** The puzzle just played, if this session generated it — used to build the
   *  share text and challenge link. May be null on a fresh load (page opened
   *  after already completing today's daily in a previous session). */
  puzzle: Puzzle | null;
  streak: number;
  onSwitchToFreePlay: () => void;
  onShowStats: () => void;
}

export function DailyCompleted({ record, puzzle, streak, onSwitchToFreePlay, onShowStats }: Props) {
  const [countdown, setCountdown] = useState(() => formatCountdown(msUntilNextDaily()));
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setCountdown(formatCountdown(msUntilNextDaily())), 1000);
    return () => clearInterval(id);
  }, []);

  const diff = record.linksUsed - record.par;
  const resultText = record.gaveUp
    ? "Gave up"
    : diff <= 0
    ? "Perfect — par!"
    : `+${diff} over par`;

  async function share() {
    if (!puzzle) return;
    const text = buildShareText({
      puzzle,
      linksUsed: record.linksUsed,
      par: record.par,
      hintsUsed: record.hintsUsed,
      gaveUp: record.gaveUp,
      streak,
    });
    if (await shareOrCopy(text)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  }

  return (
    <div className="mt-8 mx-auto max-w-md glass card-glow rounded-2xl p-6 text-center animate-pop">
      <div className="text-4xl mb-1">{record.gaveUp ? "💀" : "✅"}</div>
      <h3 className="font-display text-2xl font-extrabold text-kit-white">Daily #{record.dailyNumber} done</h3>
      <p className={`mt-1 font-semibold ${record.gaveUp ? "text-foul" : "text-turf"}`}>{resultText}</p>
      {!record.gaveUp && (
        <p className="text-sm text-kit-gray mt-1">
          {record.linksUsed} links (par {record.par})
        </p>
      )}
      {streak >= 2 && <p className="text-sm text-whistle font-semibold mt-1">🔥 {streak} day streak</p>}

      <div className="mt-5 rounded-xl bg-pitch-light/60 border border-pitch-border py-3">
        <div className="text-[11px] uppercase tracking-wider text-kit-dim mb-1">Next daily in</div>
        <div className="font-display text-2xl font-bold text-electric tabular-nums">{countdown}</div>
      </div>

      <div className="mt-5 flex gap-2">
        <Button variant="ghost" className="flex-1" onClick={share} disabled={!puzzle}>
          {copied ? "Copied!" : "Share"}
        </Button>
        <Button variant="ghost" className="flex-1" onClick={onShowStats}>
          📊 Stats
        </Button>
      </div>
      <Button className="mt-2 w-full" onClick={onSwitchToFreePlay}>
        🎲 Play free mode
      </Button>
    </div>
  );
}
