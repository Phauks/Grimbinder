/**
 * `model/fixtures.test-support.ts` on the app's committed characters, for the tests of that data
 * itself. Everything else tests on Last Orders. Node only (reads static/data).
 */
import type { CharacterId } from '#lib/core/data/index.ts';
import { tablesFor } from '#lib/core/model/tables.test-support.ts';
import { scenarioOn } from './scenario.ts';
import { committedGameData } from './committed-data.ts';

export {
	inPlayRules,
	run,
	type CastGame,
	type CastStep
} from '#lib/core/model/tables.test-support.ts';

const TEST_SCRIPT_IDS: CharacterId[] = [
	// Trouble Brewing
	'washerwoman',
	'librarian',
	'investigator',
	'chef',
	'empath',
	'fortuneteller',
	'undertaker',
	'monk',
	'ravenkeeper',
	'virgin',
	'slayer',
	'soldier',
	'mayor',
	'butler',
	'drunk',
	'recluse',
	'saint',
	'poisoner',
	'spy',
	'scarletwoman',
	'baron',
	'imp',
	// Others
	'tealady',
	'philosopher',
	'lunatic',
	'marionette',
	'zombuul',
	'legion'
];

const tables = tablesFor(committedGameData(), TEST_SCRIPT_IDS);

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
