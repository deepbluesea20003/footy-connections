import { Router } from "express";
import { z } from "zod";
import type { GameService } from "../services/game.js";
import type { Player } from "../types/player.js";
import type { ClubInfo } from "../db/loader.js";
import type { PathStep } from "../types/graph.js";

const Difficulty = z.enum(["easy", "medium", "hard"]);

const NewRequest = z.object({
  difficulty: Difficulty.default("medium"),
  leagues: z.array(z.string().max(20)).max(40).optional(),
  mode: z.enum(["random", "daily"]).optional(),
  pair: z
    .object({ player1: z.string().min(1).max(120), player2: z.string().min(1).max(120) })
    .optional(),
});

const PairRequest = z.object({
  from: z.string().min(1).max(120),
  to: z.string().min(1).max(120),
  via: z
    .object({ clubId: z.string().max(120).optional(), season: z.string().max(20).optional() })
    .optional(),
});

const SolutionRequest = z.object({
  player1: z.string().min(1).max(120),
  player2: z.string().min(1).max(120),
});

// Day index for the daily challenge — days since launch, UTC.
const DAILY_EPOCH = Date.UTC(2026, 5, 1); // 2026-06-01
function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}
function dailyNumber(): number {
  const today = Date.parse(todayUtc()); // ISO date string parses as UTC midnight
  return Math.floor((today - DAILY_EPOCH) / 86_400_000) + 1;
}

export function createGameRouter(
  game: GameService,
  playerLookup: Map<string, Player>,
  clubsById: Map<string, ClubInfo>
): Router {
  const router = Router();

  const decoratePath = (path: PathStep[]): PathStep[] =>
    path.map((step) => ({
      ...step,
      playerImageUrl: playerLookup.get(step.playerId)?.imageUrl ?? null,
      clubCrestUrl: (step.clubId ? clubsById.get(step.clubId)?.crestUrl : undefined) ?? null,
    }));

  router.get("/game/leagues", (_req, res) => {
    res.json({ leagues: game.listLeagues() });
  });

  router.post("/game/new", (req, res) => {
    const parsed = NewRequest.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid request", details: parsed.error.issues });
      return;
    }

    // "Challenge a friend" — an explicit pair takes precedence over
    // mode/difficulty/leagues.
    if (parsed.data.pair) {
      const { player1, player2 } = parsed.data.pair;
      const result = game.puzzleFromPair(player1, player2);
      if (!result.ok) {
        if (result.reason === "player_not_found") {
          res.status(404).json({ error: "player_not_found", details: "One or both players are not in the graph." });
          return;
        }
        const details =
          result.reason === "same_player"
            ? "Pick two different players."
            : "No connection found between these two players.";
        res.status(422).json({ error: result.reason, details });
        return;
      }
      res.json({
        puzzleId: `pair:${player1}|${player2}`,
        difficulty: "custom",
        ...result.puzzle,
        custom: true,
      });
      return;
    }

    const daily = parsed.data.mode === "daily";
    const difficulty = daily ? "medium" : parsed.data.difficulty;
    const seed = daily ? `daily:${todayUtc()}` : undefined;

    const puzzle = game.generatePuzzle({ difficulty, leagues: daily ? undefined : parsed.data.leagues, seed });
    if (!puzzle) {
      res.status(503).json({ error: "puzzle_unavailable", details: "Could not build a puzzle — try a different difficulty or fewer leagues." });
      return;
    }
    res.json({
      puzzleId: seed ?? `${puzzle.player1.id}|${puzzle.player2.id}`,
      difficulty,
      ...puzzle,
      ...(daily ? { daily: true, dailyNumber: dailyNumber() } : {}),
    });
  });

  router.post("/game/guess", (req, res) => {
    const parsed = PairRequest.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid request", details: parsed.error.issues });
      return;
    }
    res.json(game.linkBetween(parsed.data.from, parsed.data.to, parsed.data.via));
  });

  // A whole-season squad — the pool of valid next picks in the graph game.
  router.get("/game/squad", (req, res) => {
    const clubId = typeof req.query.clubId === "string" ? req.query.clubId : "";
    const season = typeof req.query.season === "string" ? req.query.season : "";
    if (!clubId || !season) {
      res.status(400).json({ error: "Invalid request", details: "clubId and season required" });
      return;
    }
    const squad = game.seasonSquad(clubId, season);
    if (!squad) {
      res.status(404).json({ error: "squad_not_found" });
      return;
    }
    res.json(squad);
  });

  router.post("/game/hint", (req, res) => {
    const parsed = PairRequest.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid request", details: parsed.error.issues });
      return;
    }
    res.json(game.hintFor(parsed.data.from, parsed.data.to));
  });

  router.post("/game/solution", (req, res) => {
    const parsed = SolutionRequest.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid request", details: parsed.error.issues });
      return;
    }
    const result = game.solve(parsed.data.player1, parsed.data.player2);
    if (!result) {
      res.status(404).json({ error: "player_not_found", details: "Player not in graph" });
      return;
    }
    res.json({ ...result, path: decoratePath(result.path) });
  });

  return router;
}
