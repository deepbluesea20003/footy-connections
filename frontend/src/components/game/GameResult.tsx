import { useEffect, useState } from "react";
import confetti from "canvas-confetti";
import type { Puzzle } from "../../types";
import { saveTodaysDaily } from "../../game/daily";
import { recordResult } from "../../game/stats";
import { buildShareText, challengeUrl, shareOrCopy } from "../../game/share";
import { Button } from "../ui/Button";

interface Props {
  puzzle: Puzzle;
  linksUsed: number;
  par: number;
  hintsUsed: number;
  onNewGame: () => void;
}

function scoreLabel(diff: number): { text: string; tone: string } {
  if (diff <= 0) return { text: "Perfect — par!", tone: "text-turf" };
  if (diff === 1) return { text: "+1 over par", tone: "text-whistle" };
  return { text: `+${diff} over par`, tone: "text-whistle" };
}

export function GameResult({ puzzle, linksUsed, par, hintsUsed, onNewGame }: Props) {
  const [copied, setCopied] = useState(false);
  const [challengeCopied, setChallengeCopied] = useState(false);
  const diff = linksUsed - par;
  const score = scoreLabel(diff);

  const stats = recordResult({
    puzzleId: puzzle.puzzleId,
    won: true,
    gaveUp: false,
    linksUsed,
    par,
    hintsUsed,
    dailyNumber: puzzle.dailyNumber,
  });

  useEffect(() => {
    const fire = (ratio: number, opts: confetti.Options) =>
      confetti({ origin: { y: 0.6 }, particleCount: Math.floor(180 * ratio), ...opts });
    fire(0.25, { spread: 26, startVelocity: 55, colors: ["#15e081", "#1565FF"] });
    fire(0.35, { spread: 60, colors: ["#15e081", "#1565FF", "#fbbf24"] });
    fire(0.2, { spread: 100, decay: 0.91, scalar: 0.9 });

    // Persist a completed daily so it can't be replayed for a fresh score.
    if (puzzle.daily && puzzle.dailyNumber != null) {
      saveTodaysDaily({ dailyNumber: puzzle.dailyNumber, linksUsed, par, hintsUsed });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [puzzle, linksUsed, par, hintsUsed]);

  async function share() {
    const text = buildShareText({ puzzle, linksUsed, par, hintsUsed, streak: stats.daily.current });
    if (await shareOrCopy(text)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  }

  async function challengeFriend() {
    const url = challengeUrl(puzzle);
    if (navigator.share) {
      try {
        await navigator.share({ text: `Beat my Footy Connections chain: ${puzzle.player1.name} → ${puzzle.player2.name}`, url });
        return;
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setChallengeCopied(true);
      setTimeout(() => setChallengeCopied(false), 1800);
    } catch {
      /* clipboard unavailable */
    }
  }

  return (
    <div className="mt-8 mx-auto max-w-md glass card-glow rounded-2xl p-6 text-center animate-pop">
      <div className="text-4xl mb-1">🎉</div>
      <h3 className="font-display text-2xl font-extrabold text-kit-white">Connected!</h3>
      <p className={`mt-1 font-semibold ${score.tone}`}>{score.text}</p>

      <div className="mt-5 grid grid-cols-3 gap-2">
        {[
          { k: "Links", v: linksUsed },
          { k: "Par", v: par },
          { k: "Hints", v: hintsUsed },
        ].map((s) => (
          <div key={s.k} className="rounded-xl bg-pitch-light/60 border border-pitch-border py-3">
            <div className="font-display text-2xl font-bold text-turf">{s.v}</div>
            <div className="text-[11px] uppercase tracking-wider text-kit-dim mt-0.5">{s.k}</div>
          </div>
        ))}
      </div>

      <div className="mt-5 flex gap-2">
        <Button variant="ghost" className="flex-1" onClick={share}>
          {copied ? "Copied!" : "Share result"}
        </Button>
        <Button className="flex-1" onClick={onNewGame}>
          New game
        </Button>
      </div>
      <Button variant="ghost" className="mt-2 w-full" onClick={challengeFriend}>
        {challengeCopied ? "Copied!" : "🤝 Challenge a friend to this pair"}
      </Button>
    </div>
  );
}
