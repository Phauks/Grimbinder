/**
 * `model/fixtures.test-support.ts` on the app's committed characters, for the tests of that data
 * itself. Everything else tests on Last Orders. Node only (reads static/data).
 */
import type { CharacterId } from '#lib/core/data/index.ts';
import { tablesFor } from '#lib/core/model/tables.test-support.ts';
import { scenarioOn } from './scenario.ts';
import { testGameData } from './committed-data.ts';

export {
	inPlayRules,
	run,
	type CastGame,
	type CastStep
} from '#lib/core/model/tables.test-support.ts';

const TEST_SCRIPT_IDS: CharacterId[] = [
	// Trouble Brewing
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

/** `scenario` on these characters. */
export const scenario = scenarioOn(tables);
