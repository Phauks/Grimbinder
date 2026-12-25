/**
 * Shared test fixtures: Last Orders' characters, a deterministic engine context, and helpers to
 * run commands. Node only (reads static/data), so excluded from the Worker build.
 */
import type { CharacterId } from '#lib/core/data/index.ts';
import { testGameData } from '#lib/core/testing/game-data.ts';
import { tablesFor } from './tables.test-support.ts';

export {
	codes,
	inPlayRules,
	refused,
	run,
	warned,
	type CastGame,
	type CastStep
} from './tables.test-support.ts';

/** A test script: First Round plus characters the model tests need. */
const TEST_SCRIPT_IDS: CharacterId[] = [
	// First Round
	'barkeep',
	'bookkeeper',
	'privateeye',
	'cardcounter',
	'pianoplayer',
	'cardreader',
	'coroner',
	'deputy',
	'telegraphoperator',
	'newlywed',
	'gunfighter',
	'sheriff',
	'saloonowner',
	'hiredhand',
	'impostor',
	'loner',
	'folkhero',
	'apothecary',
	'peepingtom',
	'righthand',
	'railroadtycoon',
	'outlaw',
	// Others
	'schoolteacher',
	'jackofalltrades',
	'pretender',
	'patsy',
	'revenant',
	'theposse'
];

const tables = tablesFor(testGameData(), TEST_SCRIPT_IDS);

export const {
	gameData,
	testScript,
	testCharacters,
	testContext,
	newGame,
	plainGame,
	castWith,
	castGame
} = tables;
