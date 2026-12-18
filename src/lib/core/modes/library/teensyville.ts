import { BOTC } from '#lib/core/data/ruleset/botc.ts';
import { TEENSYVILLE_SHEET } from '#lib/core/rules/setup/teensyville.ts';
import { currentGame } from '../games.ts';
import { GAME_MODE_FORMAT, type GameMode } from '../types.ts';

const WIKI = 'https://wiki.bloodontheclocktower.com/Teensyville';
const TPI = 'https://bloodontheclocktower.com/';

/** Blood on the Clocktower's setup sheet for 5 and 6 players, the only counts Teensyville uses. */
function smallTable(): GameMode['game'] {
	const setup = BOTC.setup;
	if (setup.kind !== 'table') return {};
	return {
		setup: {
			kind: 'table',
			min: 5,
			max: 6,
			counts: Object.fromEntries(
				Object.entries(setup.counts).filter(([players]) => Number(players) <= 6)
			)
		}
	};
}

/**
 * Teensyville: Blood on the Clocktower for 5 or 6 players, on a smaller script of six
 * Townsfolk, two Outsiders, two Minions and two Demons (https://wiki.bloodontheclocktower.com/Teensyville).
 * A Clocktower game mode rather than a Script builder switch (Trevor, 2026-12-18: "teensyville,
 * feels like a varient for botc at low player counts"): the Script builder measures a script
 * against its counts, and a game started in it deals for 5 or 6 players.
 */
export const TEENSYVILLE: GameMode = {
	format: GAME_MODE_FORMAT,
	id: 'teensyville',
	name: 'Teensyville',
	games: [currentGame(BOTC)],
	about:
		'Smaller scripts for 5 or 6 players: six Townsfolk, two Outsiders, two Minions and two Demons.',
	sources: [
		{ title: 'Teensyville (Blood on the Clocktower wiki)', url: WIKI },
		{ title: 'Blood on the Clocktower', url: TPI }
	],
	authors: [{ title: 'The Pandemonium Institute', url: TPI }],
	setup: {},
	game: { ...smallTable(), scripts: { counts: { ...TEENSYVILLE_SHEET } } }
};
