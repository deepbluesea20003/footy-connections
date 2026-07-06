import { describe, it, expect } from "vitest";
import { markLoanStints, splitReturnSpells } from "../../src/utils/loans.js";
import type { ClubStint } from "../../src/types/player.js";

const stint = (club: string, seasons: string[]): ClubStint => ({ club, clubId: club, seasons });

/** The production pipeline: split return spells, then flag loans. */
function segment(clubs: ClubStint[]): ClubStint[] {
  const spells = splitReturnSpells(clubs);
  markLoanStints(spells);
  return spells;
}

const summary = (c: ClubStint) => `${c.club} ${c.seasons[0]}..${c.seasons[c.seasons.length - 1]}${c.loan ? " (loan)" : ""}`;

describe("splitReturnSpells", () => {
  it("splits a leave-and-return club into separate spells (the Lukaku case)", () => {
    const clubs = [
      stint("Chelsea", ["2011-12", "2012-13", "2021-22"]),
      stint("Everton", ["2013-14", "2014-15", "2015-16", "2016-17"]),
      stint("Man Utd", ["2017-18", "2018-19"]),
      stint("Inter", ["2019-20", "2020-21", "2022-23"]),
      stint("Roma", ["2023-24"]),
      stint("Napoli", ["2024-25", "2025-26"]),
    ];
    const spells = segment(clubs);
    expect(spells.map(summary)).toEqual([
      "Chelsea 2011-12..2012-13",
      "Chelsea 2021-22..2021-22",
      "Everton 2013-14..2016-17",
      "Man Utd 2017-18..2018-19",
      "Inter 2019-20..2020-21",
      "Inter 2022-23..2022-23",
      "Roma 2023-24..2023-24",
      "Napoli 2024-25..2025-26",
    ]);
    // Crucially: his permanent Everton / Man Utd / Inter moves are NOT loans —
    // the old single Chelsea 2011–2021 span used to swallow all of them.
    expect(spells.every((c) => !c.loan)).toBe(true);
  });

  it("keeps a gap merged when the player appeared nowhere else during it", () => {
    const clubs = [stint("A", ["2014-15", "2016-17"])]; // injury / data hole
    expect(segment(clubs).map(summary)).toEqual(["A 2014-15..2016-17"]);
  });

  it("passes stints with no parseable seasons through unchanged", () => {
    const clubs = [stint("A", []), stint("B", ["??", "2010-11"])];
    const spells = segment(clubs);
    expect(spells).toHaveLength(2);
    expect(spells[1].seasons).toContain("??");
  });
});

describe("markLoanStints (on split spells)", () => {
  it("flags same-season nesting: a B-team spell inside the senior run (the Malen case)", () => {
    const clubs = [
      stint("PSV", ["2017-18", "2018-19", "2019-20", "2020-21"]),
      stint("Jong PSV", ["2017-18"]),
    ];
    const spells = segment(clubs);
    const loan = Object.fromEntries(spells.map((c) => [c.club, !!c.loan]));
    expect(loan).toEqual({ PSV: false, "Jong PSV": true });
  });

  it("flags a loan overlapping parent-club seasons; sandwich spells become honest sequences (the Woodman case)", () => {
    const clubs = [
      stint("Newcastle", ["2014-15", "2015-16", "2018-19", "2019-20", "2020-21"]),
      stint("Kilmarnock", ["2016-17"]),
      stint("Aberdeen", ["2017-18"]),
      stint("Swansea", ["2019-20", "2020-21"]),
    ];
    const spells = segment(clubs);
    expect(spells.map(summary)).toEqual([
      "Newcastle 2014-15..2015-16",
      "Newcastle 2018-19..2020-21",
      "Kilmarnock 2016-17..2016-17",
      "Aberdeen 2017-18..2017-18",
      // Swansea overlaps Newcastle's own 2018–21 appearances season-for-season:
      // the one loan shape appearance data can actually prove.
      "Swansea 2019-20..2020-21 (loan)",
    ]);
  });

  it("does not flag a permanent transfer (non-nested consecutive stints)", () => {
    const clubs = [
      stint("Newcastle", ["2014-15", "2015-16"]),
      stint("Swansea", ["2016-17", "2017-18", "2018-19"]),
    ];
    const spells = segment(clubs);
    expect(spells.every((c) => !c.loan)).toBe(true);
  });

  it("does not flag equal-width overlapping stints", () => {
    const clubs = [stint("A", ["2010-11"]), stint("B", ["2010-11"])];
    const spells = segment(clubs);
    expect(spells.every((c) => !c.loan)).toBe(true);
  });
});
