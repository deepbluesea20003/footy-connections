import { useEffect, useState } from "react";
import confetti from "canvas-confetti";
import type { Puzzle, SeparationResult } from "../../types";
import { saveTodaysDaily } from "../../game/daily";
import { loadStats, recordResult } from "../../game/stats";
import { buildShareText, challengeUrl, shareOrCopy } from "../../game/share";
import { factLine } from "../../game/fact";
import { wikiLookup, type WikiSummary } from "../../utils/wikipedia";
import { getGameSolution } from "../../api/client";
import { Button } from "../ui/Button";
import { PlayerAvatar } from "../PlayerAvatar";
import { ClubBadge } from "../ClubBadge";
import { ConnectionChain } from "../ConnectionChain";
import type { ChainStep } from "./GameGraph";

interface Props {
  puzzle: Puzzle;
  steps: ChainStep[];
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

function birthYear(dateOfBirth?: string | null): number | null {
  if (!dateOfBirth) return null;
  const y = Number(dateOfBirth.slice(0, 4));
  return Number.isFinite(y) ? y : null;
}

// ── Completed chain recap ─────────────────────────────────────────────────────
// Vertical: avatar+name per player, with the connecting club crest, season,
// competition and games-together fact between each consecutive pair. Each name
// links out to Wikipedia once resolved (plain text meanwhile/on a miss).

function ChainPlayerName({ name }: { name: string }) {
  const [url, setUrl] = useState<string | null | undefined>(undefined); // undefined = loading

  useEffect(() => {
    let cancelled = false;
    void wikiLookup(name).then((s) => {
      if (!cancelled) setUrl(s?.url ?? null);
    });
    return () => {
      cancelled = true;
    };
  }, [name]);

  const className = "text-sm font-semibold text-kit-white truncate text-left";
  if (!url) return <span className={className}>{name}</span>;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className={`${className} hover:text-turf hover:underline`}>
      {name}
    </a>
  );
}

function ChainRecapList({ steps }: { steps: ChainStep[] }) {
  return (
    <ol className="flex flex-col">
      {steps.map((step, i) => {
        const next = steps[i + 1];
        return (
          <li key={`${step.player.id}-${i}`} className="flex flex-col">
            <div className="flex items-center gap-3 min-w-0">
              <PlayerAvatar src={step.player.imageUrl} name={step.player.name} size={38} />
              <ChainPlayerName name={step.player.name} />
            </div>
            {next && (
              <div className="flex items-start gap-3 pl-[19px]">
                <div className="w-px self-stretch bg-pitch-border" />
                <div className="flex items-center gap-2 py-1.5 min-w-0">
                  <ClubBadge name={step.via?.club ?? ""} crestUrl={step.via?.crestUrl ?? null} size={22} />
                  <p className="text-xs text-kit-gray text-left leading-snug min-w-0">
                    {step.via ? factLine(step.via) : "Teammates"}
                  </p>
                </div>
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

// ── "From Wikipedia" card ──────────────────────────────────────────────────────

function WikiCard({ name, opts }: { name: string; opts: { nationality?: string | null; birthYear?: number | null } }) {
  const [summary, setSummary] = useState<WikiSummary | null | undefined>(undefined); // undefined = loading

  useEffect(() => {
    let cancelled = false;
    setSummary(undefined);
    void wikiLookup(name, opts).then((s) => {
      if (!cancelled) setSummary(s);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name]);

  if (summary === null) return null; // no hit — fail silently, no empty card
  return (
    <div className="rounded-xl border border-pitch-border bg-pitch-light/40 p-3 text-left">
      <p className="text-[10px] uppercase tracking-wider text-kit-dim mb-1">From Wikipedia</p>
      {summary === undefined ? (
        <div className="h-4 w-2/3 rounded bg-pitch-border/60 animate-pulse" />
      ) : (
        <>
          <p className="text-xs text-kit-gray leading-relaxed line-clamp-3">{summary.extract}</p>
          <a
            href={summary.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block mt-1.5 text-xs font-medium text-turf hover:text-turf-dark"
          >
            Read more →
          </a>
        </>
      )}
    </div>
  );
}

// ── Par route expander ────────────────────────────────────────────────────────

function ParRouteExpander({ puzzle, par }: { puzzle: Puzzle; par: number }) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [solution, setSolution] = useState<SeparationResult | null>(null);

  async function toggle() {
    if (open) {
      setOpen(false);
      return;
    }
    setOpen(true);
    if (solution) return;
    setLoading(true);
    try {
      const sol = await getGameSolution(puzzle.player1.id, puzzle.player2.id);
      setSolution(sol);
    } catch {
      setSolution(null);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mt-4">
      <button
        onClick={toggle}
        className="text-xs font-medium text-electric hover:text-electric-dark"
      >
        {open ? "Hide" : `See a par-${par} route`} {open ? "▴" : "▾"}
      </button>
      {open && (
        <div className="mt-3 rounded-xl border border-pitch-border bg-pitch-light/40 p-3 animate-slide-up">
          {loading && <p className="text-xs text-kit-dim py-2">Loading shortest route…</p>}
          {!loading && solution?.found && <ConnectionChain path={solution.path} />}
          {!loading && !solution?.found && <p className="text-xs text-kit-dim py-2">Couldn't load a route.</p>}
        </div>
      )}
    </div>
  );
}

export function GameResult({ puzzle, steps, linksUsed, par, hintsUsed, onNewGame }: Props) {
  const [copied, setCopied] = useState(false);
  const [challengeCopied, setChallengeCopied] = useState(false);
  const diff = linksUsed - par;
  const score = scoreLabel(diff);

  // Initialise from whatever's on disk so share() never sees undefined stats;
  // the effect below records this win (idempotent per puzzleId) and refreshes
  // it with the freshly updated streak.
  const [stats, setStats] = useState(loadStats);

  useEffect(() => {
    setStats(
      recordResult({
        puzzleId: puzzle.puzzleId,
        won: true,
        gaveUp: false,
        linksUsed,
        par,
        hintsUsed,
        dailyNumber: puzzle.dailyNumber,
      })
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [puzzle.puzzleId]);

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

      {steps.length > 1 && (
        <div className="mt-5 rounded-xl border border-pitch-border bg-pitch-light/30 p-3.5">
          <p className="text-[10px] uppercase tracking-wider text-kit-dim mb-2 text-left">Your chain</p>
          <ChainRecapList steps={steps} />
        </div>
      )}

      {linksUsed > par && <ParRouteExpander puzzle={puzzle} par={par} />}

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

      <div className="mt-5 flex flex-col gap-2.5 text-left">
        <WikiCard
          name={puzzle.player1.name}
          opts={{ nationality: puzzle.player1.nationality, birthYear: birthYear(puzzle.player1.dateOfBirth) }}
        />
        <WikiCard
          name={puzzle.player2.name}
          opts={{ nationality: puzzle.player2.nationality, birthYear: birthYear(puzzle.player2.dateOfBirth) }}
        />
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
