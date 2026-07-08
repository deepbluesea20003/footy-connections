import type { Player } from "../types/player.js";
import { manCityPlayers } from "./man-city.js";
import { liverpoolPlayers } from "./liverpool.js";
import { arsenalPlayers } from "./arsenal.js";
import { manUnitedPlayers } from "./man-united.js";
import { tottenhamPlayers } from "./tottenham.js";
import { chelseaPlayers } from "./chelsea.js";
import { otherClubPlayers } from "./other-clubs.js";

const allPlayers: Player[] = [
  ...manCityPlayers,
  ...liverpoolPlayers,
  ...arsenalPlayers,
  ...manUnitedPlayers,
  ...tottenhamPlayers,
  ...chelseaPlayers,
  ...otherClubPlayers,
];

const ids = new Set<string>();
for (const player of allPlayers) {
  if (ids.has(player.id)) {
    throw new Error(`Duplicate player id: ${player.id}`);
  }
  ids.add(player.id);
}

/** Derive a stable, URL-safe id from a club's display name ("Manchester City" ->
 *  "manchester-city"). Seed stints carry no real Transfermarkt id, so this is a
 *  synthetic stand-in — deliberately *not* numeric, so `crestUrl()` (which builds
 *  a Transfermarkt image URL from a numeric id) is never handed one; downstream
 *  crest lookups go through `clubsById`, which is empty in seed mode anyway, so
 *  they resolve to null rather than a broken image URL. This is the single place
 *  seed data gets club ids — every stint across the seven data files runs through
 *  here rather than being hand-edited. */
function slugifyClub(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "") // strip combining diacritics (é -> e)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

for (const player of allPlayers) {
  for (const stint of player.clubs) {
    if (!stint.clubId) stint.clubId = slugifyClub(stint.club);
  }
}

export const players = allPlayers;

export const playerLookup = new Map<string, Player>(
  allPlayers.map((p) => [p.id, p])
);
