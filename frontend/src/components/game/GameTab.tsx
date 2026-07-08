import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { Difficulty, HintResult, Puzzle, SeparationResult } from "../../types";
import { newGame, getHint, getGameSolution } from "../../api/client";
import { GamePane, type GameStateOut } from "./GamePane";
import { GameSettings } from "./GameSettings";
import { GameResult } from "./GameResult";
import { ModeSwitch, type GameMode } from "./ModeSwitch";
import { DailyCompleted } from "./DailyCompleted";
import { StatsModal } from "./StatsModal";
import { HowToPlayModal } from "./HowToPlayModal";
import { ConnectionChain } from "../ConnectionChain";
import { ClubBadge } from "../ClubBadge";
import { Button } from "../ui/Button";
import { getTodaysDaily, saveTodaysDaily, formatCountdown, msUntilNextDaily } from "../../game/daily";
import { loadStats, recordResult } from "../../game/stats";
import { challengeUrl, shareOrCopy } from "../../game/share";

interface Settings {
  difficulty: Difficulty;
  leagues: string[];
}

const SETTINGS_KEY = "fc.game.settings";

function loadSettings(): Settings {
  try {
    const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "");
    if (s?.difficulty) return { difficulty: s.difficulty, leagues: Array.isArray(s.leagues) ? s.leagues : [] };
  } catch {
    /* ignore */
  }
  return { difficulty: "medium", leagues: [] };
}

/** Parse ?p1=..&p2=.. from the hash's query part, if present. */
function friendPairFromHash(): { player1: string; player2: string } | null {
  const q = window.location.hash.split("?")[1];
  if (!q) return null;
  const params = new URLSearchParams(q);
  const p1 = params.get("p1");
  const p2 = params.get("p2");
  return p1 && p2 ? { player1: p1, player2: p2 } : null;
}

function HintCard({ hint, onClose }: { hint: HintResult; onClose: () => void }) {
  if (!hint.found) {
    return (
      <div className="mx-auto max-w-md mt-4 rounded-xl border border-pitch-border bg-pitch-light/70 p-3 text-sm text-kit-gray">
        No hint available from here.
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-md mt-4 rounded-xl border border-whistle/40 bg-whistle/10 p-3 animate-slide-up">
      <div className="flex items-center justify-between mb-1">
        <span className="text-xs uppercase tracking-wider text-whistle font-semibold">💡 Hint</span>
        <button onClick={onClose} className="text-kit-dim hover:text-kit-white text-sm">
          dismiss
        </button>
      </div>
      <div className="flex items-center gap-2">
        <ClubBadge name={hint.club ?? ""} crestUrl={hint.crestUrl} size={26} />
        <div className="text-sm text-kit-white">
          In the clubs above, try{" "}
          <span className="font-semibold">
            {hint.club} ({hint.season})
          </span>
          {hint.isFinal ? (
            <> — that squad reaches the target.</>
          ) : (
            hint.player && (
              <>
                {" "}
                — then pick someone whose name starts with{" "}
                <span className="font-semibold">{hint.player.initial}</span>
                {hint.player.nationality ? ` (${hint.player.nationality})` : ""}.
              </>
            )
          )}
        </div>
      </div>
    </div>
  );
}

const SEEN_HELP_KEY = "fc.seenHelp";

export function GameTab() {
  const [friendPair, setFriendPair] = useState(friendPairFromHash);
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [showSettings, setShowSettings] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const [stats, setStats] = useState(loadStats);
  const [showHelp, setShowHelp] = useState(() => {
    try {
      return !localStorage.getItem(SEEN_HELP_KEY);
    } catch {
      return false;
    }
  });

  function closeHelp() {
    setShowHelp(false);
    try {
      localStorage.setItem(SEEN_HELP_KEY, "1");
    } catch {
      /* ignore — worst case it reopens next visit */
    }
  }

  // A friend-challenge link always wins; otherwise default to Daily unless
  // today's is already done.
  const [mode, setMode] = useState<GameMode>(() =>
    friendPair ? "free" : getTodaysDaily() ? "free" : "daily"
  );
  const [dailyRecord, setDailyRecord] = useState(() => (friendPair ? null : getTodaysDaily()));
  const [dailyNumberHint, setDailyNumberHint] = useState<number | null>(() => dailyRecord?.dailyNumber ?? null);
  // Deliberately set (not derived): true when Daily mode should render the
  // "already done" summary instead of an active/just-finished puzzle. Starts
  // true only if today's daily was completed in an earlier session; a fresh
  // win in *this* session shows the normal GameResult card first.
  const [dailyPanelMode, setDailyPanelMode] = useState<boolean>(() => !friendPair && !!getTodaysDaily());

  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; retryable: boolean } | null>(null);

  const [game, setGame] = useState<GameStateOut | null>(null);
  const [hint, setHint] = useState<HintResult | null>(null);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [revealed, setRevealed] = useState<SeparationResult | null>(null);
  const [challengeCopied, setChallengeCopied] = useState(false);

  const won = !!game?.won;
  const gameOver = won || revealed !== null;

  const start = useCallback(
    async (opts: { difficulty?: Difficulty; leagues?: string[]; mode?: "daily"; pair?: { player1: string; player2: string } }) => {
      setLoading(true);
      setError(null);
      setGame(null);
      setHint(null);
      setHintsUsed(0);
      setRevealed(null);
      if (opts.mode === "daily") setDailyPanelMode(false); // actively (re)loading today's puzzle
      try {
        const p = await newGame(
          opts.pair
            ? { pair: opts.pair }
            : opts.mode === "daily"
            ? { mode: "daily" }
            : { difficulty: opts.difficulty, leagues: opts.leagues }
        );
        setPuzzle(p);
        if (p.daily && p.dailyNumber != null) setDailyNumberHint(p.dailyNumber);
      } catch (e) {
        const message = e instanceof Error ? e.message : "Couldn't start a game.";
        // 404/422 from a bad friend-challenge pair aren't fixed by retrying.
        const retryable = !opts.pair;
        setError({ message, retryable });
      } finally {
        setLoading(false);
      }
    },
    []
  );

  // Daily if today's is unplayed, else free play with saved settings — the
  // non-challenge default flow. Shared by the initial mount and by leaving a
  // friend challenge, so both agree on what "normal" looks like.
  const enterDefaultFlow = useCallback(() => {
    if (getTodaysDaily()) {
      setMode("free");
      setDailyRecord(null);
      void start({ difficulty: settings.difficulty, leagues: settings.leagues });
    } else {
      setMode("daily");
      void start({ mode: "daily" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start, settings.difficulty, settings.leagues]);

  // Leave a friend-challenge puzzle for good: drop the query from the URL (so
  // a refresh doesn't re-enter it) and fall back to the normal daily/free flow.
  const exitChallenge = useCallback(() => {
    history.replaceState(null, "", window.location.pathname + "#/game");
    setFriendPair(null);
    enterDefaultFlow();
  }, [enterDefaultFlow]);

  // Kick off the right initial game on mount: a friend challenge wins; else
  // daily if unplayed, else free play with saved settings.
  useEffect(() => {
    if (friendPair) {
      void start({ pair: friendPair });
    } else if (mode === "daily") {
      void start({ mode: "daily" });
    } else {
      void start({ difficulty: settings.difficulty, leagues: settings.leagues });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onGraphState = useCallback((s: GameStateOut) => {
    setGame(s);
    setHint(null); // a move/undo invalidates the previous hint
  }, []);

  // GameResult owns writing the daily record + stats on win (so it can also
  // build the share text with the fresh streak); mirror that back into
  // GameTab's own state so the mode switch / completed-panel logic sees it
  // without waiting for a remount.
  useEffect(() => {
    if (!won || !puzzle) return;
    setStats(loadStats());
    if (puzzle.daily) setDailyRecord(getTodaysDaily());
  }, [won, puzzle]);

  async function handleHint() {
    if (!puzzle || gameOver || !game) return;
    try {
      const h = await getHint(game.tipId, puzzle.player2.id);
      setHint(h);
      setHintsUsed((n) => n + 1);
    } catch {
      /* ignore */
    }
  }

  async function handleReveal() {
    if (!puzzle) return;
    try {
      const sol = await getGameSolution(puzzle.player1.id, puzzle.player2.id);
      setRevealed(sol);
      // Giving up on the daily records it as played (gaveUp) and burns the
      // streak — no retry-for-score.
      if (puzzle.daily && puzzle.dailyNumber != null) {
        const linksUsed = game?.chainLength ?? 0;
        saveTodaysDaily({ dailyNumber: puzzle.dailyNumber, linksUsed, par: puzzle.par, hintsUsed, gaveUp: true });
        setStats(
          recordResult({
            puzzleId: puzzle.puzzleId,
            won: false,
            gaveUp: true,
            linksUsed,
            par: puzzle.par,
            hintsUsed,
            dailyNumber: puzzle.dailyNumber,
          })
        );
        setDailyRecord(getTodaysDaily());
      } else {
        setStats(
          recordResult({
            puzzleId: puzzle.puzzleId,
            won: false,
            gaveUp: true,
            linksUsed: game?.chainLength ?? 0,
            par: puzzle.par,
            hintsUsed,
          })
        );
      }
    } catch {
      /* ignore */
    }
  }

  async function challengeFriendFromReveal() {
    if (!puzzle) return;
    const url = challengeUrl(puzzle);
    if (await shareOrCopy(`Beat my Footy Connections chain: ${puzzle.player1.name} → ${puzzle.player2.name}\n${url}`)) {
      setChallengeCopied(true);
      setTimeout(() => setChallengeCopied(false), 1800);
    }
  }

  function switchMode(next: GameMode) {
    // Mid-challenge the switch is the escape hatch: drop the pair first (and
    // skip the "already in this mode" no-op below — mode is already "free"
    // while a friendPair is active, but we still need to actually start).
    const leavingChallenge = !!friendPair;
    if (leavingChallenge) {
      history.replaceState(null, "", window.location.pathname + "#/game");
      setFriendPair(null);
    } else if (next === mode) {
      return;
    }
    setMode(next);
    if (next === "daily") {
      const today = getTodaysDaily();
      setDailyRecord(today);
      if (today) {
        setDailyPanelMode(true); // show the completed summary, not a fresh puzzle
      } else {
        void start({ mode: "daily" });
      }
    } else {
      setDailyRecord(null);
      void start({ difficulty: settings.difficulty, leagues: settings.leagues });
    }
  }

  const isFriendChallenge = !!puzzle?.custom;
  const diffLabel = puzzle?.daily
    ? `Daily #${puzzle.dailyNumber}`
    : isFriendChallenge
    ? "🤝 Friend challenge"
    : puzzle?.difficulty ?? settings.difficulty;

  const replay = () => {
    if (mode === "daily") {
      if (gameOver) {
        // Daily's locked once finished — "New game" from the win/reveal card
        // routes to the completed summary rather than re-fetching (the seed
        // is deterministic per day, so re-fetching would just replay it).
        setDailyRecord(getTodaysDaily());
        setDailyPanelMode(true);
      } else {
        void start({ mode: "daily" });
      }
    } else if (isFriendChallenge && friendPair) {
      // Once the challenge is won/revealed, "New game" shouldn't just restart
      // the same pair forever — leave it for the normal daily/free flow.
      // Mid-game, restarting the same pair is still fine.
      if (gameOver) {
        exitChallenge();
      } else {
        void start({ pair: friendPair });
      }
    } else {
      void start({ difficulty: settings.difficulty, leagues: settings.leagues });
    }
  };

  // The mobile action bar is fixed to the bottom edge; keep content clear of it.
  const actionBarShown = !!puzzle && !loading && !error && !gameOver;

  const gameActions = (
    <>
      <Button variant="ghost" size="sm" onClick={() => game?.undo()} disabled={!game?.canUndo}>
        ↶ Undo
      </Button>
      <Button variant="ghost" size="sm" onClick={handleHint}>
        💡 Hint{hintsUsed > 0 ? ` (${hintsUsed})` : ""}
      </Button>
      <Button variant="ghost" size="sm" onClick={handleReveal}>
        Give up
      </Button>
    </>
  );

  // Show a subtle "already done" chip when we defaulted to free play because
  // today's daily was already completed.
  const doneToday = mode === "free" && !friendPair && getTodaysDaily();

  const showDailyCompletedPanel = mode === "daily" && dailyPanelMode && !friendPair && dailyRecord != null;

  return (
    <section className={`animate-slide-up ${actionBarShown ? "pb-20 sm:pb-0" : ""}`}>
      <div className="mb-4">
        {/* Rendered during a friend challenge too, as the escape hatch out of
            it — switching mode exits the challenge first (see switchMode). */}
        <ModeSwitch mode={mode} dailyNumber={dailyNumberHint} onChange={switchMode} />
        {doneToday && (
          <p className="mt-2 text-center text-xs text-kit-dim">
            ✓ Daily #{doneToday.dailyNumber} done — next in {formatCountdown(msUntilNextDaily())}
          </p>
        )}
      </div>

      {/* Scoreboard / controls */}
      <div className="mx-auto max-w-3xl mb-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-pitch-light border border-pitch-border px-3 py-1 text-xs font-semibold uppercase tracking-wider text-turf capitalize">
            {diffLabel}
          </span>
          {puzzle && !showDailyCompletedPanel && (
            <span className="text-xs text-kit-gray">
              Links <span className="text-kit-white font-semibold">{game?.chainLength ?? 0}</span> · Par{" "}
              <span className="text-kit-white font-semibold">{puzzle.par}</span>
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <Button variant="ghost" size="sm" onClick={() => setShowHelp(true)} title="How to play">
            ?
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setShowStats(true)} title="Stats">
            📊
          </Button>
          {mode === "free" && !friendPair && (
            <Button variant="ghost" size="sm" onClick={() => setShowSettings(true)} title="Settings">
              ⚙
            </Button>
          )}
          {/* Once a daily is won/given-up it's locked — no "New" replay for a
              fresh score; the completed panel (via mode switch) is the only
              way forward until tomorrow. */}
          {!showDailyCompletedPanel && !(mode === "daily" && gameOver) && (
            <Button size="sm" onClick={replay}>
              New
            </Button>
          )}
        </div>
      </div>

      {showDailyCompletedPanel && dailyRecord && (
        <DailyCompleted
          record={dailyRecord}
          puzzle={puzzle?.daily ? puzzle : null}
          streak={stats.daily.current}
          onSwitchToFreePlay={() => switchMode("free")}
          onShowStats={() => setShowStats(true)}
        />
      )}

      {!showDailyCompletedPanel && (
        <>
          {puzzle && !loading && !error && (
            <p className="mx-auto max-w-3xl mb-3 text-center text-sm text-kit-gray">
              Connect <span className="text-turf font-semibold">{puzzle.player1.name}</span> to{" "}
              <span className="text-electric font-semibold">{puzzle.player2.name}</span> — pick a club from their
              career, then hop teammate to teammate until you reach the goal.
            </p>
          )}

          {loading && (
            <div className="flex flex-col items-center gap-3 py-16">
              <div className="w-8 h-8 border-3 border-turf border-t-transparent rounded-full animate-spin" />
              <p className="text-kit-gray text-sm">Building a puzzle…</p>
            </div>
          )}

          {error && !loading && (
            <div className="max-w-md mx-auto p-6 rounded-xl bg-foul/10 border border-foul/30 text-center">
              <p className="text-foul font-medium">{error.message}</p>
              {error.retryable ? (
                <Button className="mt-4" variant="ghost" onClick={replay}>
                  Try again
                </Button>
              ) : (
                <Button className="mt-4" variant="ghost" onClick={friendPair ? exitChallenge : () => switchMode("daily")}>
                  Back to Daily
                </Button>
              )}
            </div>
          )}

          {puzzle && !loading && !error && (
            <>
              <div className="rounded-2xl glass card-glow overflow-hidden">
                <GamePane key={puzzle.puzzleId} puzzle={puzzle} disabled={gameOver} onState={onGraphState} />
              </div>

              {hint && !gameOver && <HintCard hint={hint} onClose={() => setHint(null)} />}

              {/* In-flow on desktop; a thumb-reach bar pinned to the bottom on phones,
                  where the squad grid can scroll these controls far away. The bar is
                  portalled to <body>: the section's slide-up animation leaves a
                  transform that would otherwise trap position:fixed inside it. */}
              {!gameOver && (
                <>
                  <div className="hidden sm:flex mx-auto max-w-md mt-5 justify-center gap-2">{gameActions}</div>
                  {createPortal(
                    <div className="sm:hidden fixed inset-x-0 bottom-0 z-40 flex justify-center gap-2 border-t border-pitch-border bg-pitch-light/90 backdrop-blur-md px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
                      {gameActions}
                    </div>,
                    document.body
                  )}
                </>
              )}

              {won && game && (
                <GameResult
                  puzzle={puzzle}
                  steps={game.steps}
                  linksUsed={game.chainLength}
                  par={puzzle.par}
                  hintsUsed={hintsUsed}
                  onNewGame={replay}
                />
              )}

              {revealed && (
                <div className="mt-8 mx-auto max-w-3xl glass rounded-2xl p-5 animate-slide-up">
                  <p className="text-center text-sm text-kit-gray mb-4">
                    One shortest connection ({revealed.separationNumber} links):
                  </p>
                  <ConnectionChain path={revealed.path} />
                  <div className="text-center mt-4 flex flex-col sm:flex-row justify-center gap-2">
                    <Button variant="ghost" onClick={challengeFriendFromReveal}>
                      {challengeCopied ? "Copied!" : "🤝 Challenge a friend to this pair"}
                    </Button>
                    <Button onClick={replay}>New game</Button>
                  </div>
                </div>
              )}
            </>
          )}
        </>
      )}

      {showSettings && (
        <GameSettings
          initial={settings}
          onApply={(s) => {
            setSettings(s);
            try {
              localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
            } catch {
              /* ignore */
            }
            void start({ difficulty: s.difficulty, leagues: s.leagues });
          }}
          onClose={() => setShowSettings(false)}
        />
      )}

      {showStats && <StatsModal stats={loadStats()} onClose={() => setShowStats(false)} />}

      {showHelp && <HowToPlayModal onClose={closeHelp} />}
    </section>
  );
}
