import { describe, it, expect, beforeAll } from "vitest";
import request from "supertest";
import { app, initApp } from "../../src/app.js";

beforeAll(async () => {
  await initApp();
});

describe("POST /api/game/new (custom pair)", () => {
  it("builds a custom puzzle from a connected pair", async () => {
    const res = await request(app)
      .post("/api/game/new")
      .send({ pair: { player1: "erling-haaland", player2: "kevin-de-bruyne" } });

    expect(res.status).toBe(200);
    expect(res.body.difficulty).toBe("custom");
    expect(res.body.custom).toBe(true);
    expect(res.body.puzzleId).toBe("pair:erling-haaland|kevin-de-bruyne");
    expect(res.body.par).toBe(1);
    expect(res.body.player1.id).toBe("erling-haaland");
    expect(res.body.player2.id).toBe("kevin-de-bruyne");
  });

  it("returns 404 for an unknown player id", async () => {
    const res = await request(app)
      .post("/api/game/new")
      .send({ pair: { player1: "erling-haaland", player2: "nobody-mcfakerson" } });

    expect(res.status).toBe(404);
    expect(res.body.error).toBe("player_not_found");
  });

  it("returns 422 when the same player is used twice", async () => {
    const res = await request(app)
      .post("/api/game/new")
      .send({ pair: { player1: "erling-haaland", player2: "erling-haaland" } });

    expect(res.status).toBe(422);
    expect(res.body.error).toBe("same_player");
  });
});
