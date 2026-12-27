/**
 * The game modes our Wildheart account has in the Workshop, as the tests play them: each is
 * the file as it was published, on Last Orders' characters (Trevor, 2026-12-25: "Game modes should be their own workshop
 * item"). The app ships none and knows none by its id; e2e tests add them to a device with
 * `addGameModes`.
 */
import { STANDARD } from '#lib/core/modes/library/standard.ts';
import type { GameMode } from '#lib/core/modes/types.ts';
import fleshAndBone from './flesh-and-bone.json' with { type: 'json' };
import sushiBuffet from './sushi-buffet.json' with { type: 'json' };
import teensyville from './teensyville.json' with { type: 'json' };
import twoGamesAtOnce from './two-games-at-once.json' with { type: 'json' };
import twoTowns from './two-towns-and-a-boomdandy.json' with { type: 'json' };
import whaleBuffet from './whale-buffet.json' with { type: 'json' };

/** Checked as any mode file is by the unit tests (modes.test.ts), so not read again here. */
const published = (file: unknown) => file as GameMode;

export const FLESH_AND_BONE = published(fleshAndBone);
export const SUSHI_BUFFET = published(sushiBuffet);
export const TEENSYVILLE = published(teensyville);
export const TWO_GAMES_AT_ONCE = published(twoGamesAtOnce);
export const TWO_TOWNS = published(twoTowns);
export const WHALE_BUFFET = published(whaleBuffet);

/** Standard, then ours A to Z, as New game lists them once they're added. */
export const ALL_MODES: readonly GameMode[] = [
	STANDARD,
	FLESH_AND_BONE,
	SUSHI_BUFFET,
	TEENSYVILLE,
	TWO_GAMES_AT_ONCE,
	TWO_TOWNS,
	WHALE_BUFFET
];

export function modeById(id: string): GameMode | undefined {
	return ALL_MODES.find((m) => m.id === id);
}
