import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
import { currentGame, everyGame } from '../games.ts';
import { GAME_MODE_FORMAT, type GameMode } from '../types.ts';

const TPI = 'https://bloodontheclocktower.com/';

/** Standard's description for a game: Trevor's wording (2026-10-19) with the game's name. */
export function standardAbout(game: string): string {
	return `Normal rules for ${game}`;
}

/**
 * A standard game: no part changed (https://wiki.bloodontheclocktower.com/Setup). The game
 * is The Pandemonium Institute's (Trevor, 2026-10-18: Standard's About credits TPI and its
 * sources). Its description is Trevor's own wording (2026-10-19).
 */
export const STANDARD: GameMode = {
	format: GAME_MODE_FORMAT,
	id: 'standard',
	name: 'Standard',
	games: everyGame(),
	about: standardAbout('Blood on the Clocktower'),
	sources: [
		{
			title: 'Setup (Blood on the Clocktower wiki)',
			url: 'https://wiki.bloodontheclocktower.com/Setup'
		},
		{ title: 'Blood on the Clocktower', url: TPI }
	],
	authors: [{ title: 'The Pandemonium Institute', url: TPI }],
	setup: {}
};

/**
 * Standard for the game being set up (Trevor, 2026-12-17: it "still reads as blood on the
 * clocktower when werewolf game is selected"): Blood on the Clocktower's is the one above;
 * another game's names that game and its rules' source. A game file names no authors, so none
 * are credited.
 */
export function standardFor(ruleset: Ruleset): GameMode {
	if (ruleset.id === 'botc') return STANDARD;
	return {
		format: GAME_MODE_FORMAT,
		id: STANDARD.id,
		name: STANDARD.name,
		games: [currentGame(ruleset)],
		about: standardAbout(ruleset.name),
		sources: ruleset.source ? [{ title: ruleset.name, url: ruleset.source }] : [],
		setup: {}
	};
}
