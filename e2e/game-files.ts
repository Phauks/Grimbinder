import type { Page } from '@playwright/test';
import barTheDoors from '../src/lib/core/testing/games/bar-the-doors.game.json' with { type: 'json' };
import beforeSunup from '../src/lib/core/testing/games/before-sunup.game.json' with { type: 'json' };
import crookedCouncil from '../src/lib/core/testing/games/crooked-council.game.json' with { type: 'json' };
import crossedWires from '../src/lib/core/testing/games/crossed-wires.game.json' with { type: 'json' };
import dryCounty from '../src/lib/core/testing/games/dry-county.game.json' with { type: 'json' };
import foolsGold from '../src/lib/core/testing/games/fools-gold.game.json' with { type: 'json' };
import hearts from '../src/lib/core/testing/games/hearts.game.json' with { type: 'json' };
import imposter from '../src/lib/core/testing/games/imposter.game.json' with { type: 'json' };
import lastOrders from '../src/lib/core/data/games/last-orders.game.json' with { type: 'json' };
import leadingQuestion from '../src/lib/core/testing/games/leading-question.game.json' with { type: 'json' };
import mafia from '../src/lib/core/testing/games/mafia.game.json' with { type: 'json' };
import moonword from '../src/lib/core/testing/games/moonword.game.json' with { type: 'json' };
import outOfPlace from '../src/lib/core/testing/games/out-of-place.game.json' with { type: 'json' };
import pieThief from '../src/lib/core/testing/games/pie-thief.game.json' with { type: 'json' };
import sketchyCharacter from '../src/lib/core/testing/games/sketchy-character.game.json' with { type: 'json' };
import twoCabins from '../src/lib/core/testing/games/two-cabins.game.json' with { type: 'json' };
import underYourHat from '../src/lib/core/testing/games/under-your-hat.game.json' with { type: 'json' };
import werewolf from '../src/lib/core/testing/games/werewolf.game.json' with { type: 'json' };
import { QUESTION_PACK, WORD_PACK } from '../src/lib/core/testing/word-games/packs.ts';

/** Werewolf's file, for a test that makes something of its parts. */
export const WEREWOLF_FILE = werewolf;

/** Hearts, for a test of its own screens. */
export { hearts };

const FILES = {
	werewolf,
	mafia,
	'bar-the-doors': barTheDoors,
	imposter,
	'crooked-council': crookedCouncil,
	'crossed-wires': crossedWires,
	'dry-county': dryCounty,
	'fools-gold': foolsGold,
	hearts,
	'before-sunup': beforeSunup,
	'pie-thief': pieThief,
	'sketchy-character': sketchyCharacter,
	'last-orders': lastOrders,
	'leading-question': leadingQuestion,
	moonword,
	'out-of-place': outOfPlace,
	'under-your-hat': underYourHat,
	'two-cabins': twoCabins
};

/** The games that draw their words or questions from data packs, which they need on the Workshop. */
const DRAWS = [
	'imposter',
	'crossed-wires',
	'fools-gold',
	'sketchy-character',
	'leading-question',
	'moonword',
	'under-your-hat'
];

/** Puts the word lists and questions in the Library before the page's first load. */
export async function addDataPacks(page: Page): Promise<void> {
	await page.addInitScript(
		(packs) => {
			const key = 'grim-games:data-packs:v1';
			if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(packs));
		},
		[WORD_PACK, QUESTION_PACK]
	);
}

/** The Workshop item each was downloaded as; no such items are on the test server. */
const itemOf = (game: keyof typeof FILES): string =>
	game.replaceAll('-', '').padEnd(10, '0').slice(0, 10);

/**
 * Puts a game that comes from the Workshop (Trevor, 2026-12-23: "Werewolf and Mafia should not
 * be built into the app") in the Library before the page's first load, as a download leaves it.
 */
export async function addGameFiles(page: Page, ...games: (keyof typeof FILES)[]): Promise<void> {
	if (games.some((game) => DRAWS.includes(game))) await addDataPacks(page);
	await addToLibrary(
		page,
		games.map((game) => ({ file: FILES[game], item: itemOf(game) }))
	);
}

/** Classic Mafia keeping numbers for each player (its `playerStats` part). */
export const addMafiaWithStats = (page: Page, playerStats: readonly object[]): Promise<void> =>
	addToLibrary(page, [
		{
			file: { ...FILES.mafia, game: { ...FILES.mafia.game, playerStats } },
			item: itemOf('mafia')
		}
	]);

/** A Library game with the id the Homebrew Wiki's characters are for. */
export const WIKI_GAME = 'Town by Night';
export const addWikiGame = (page: Page): Promise<void> =>
	addToLibrary(page, [
		{ file: { ...FILES['last-orders'], id: 'botc', name: WIKI_GAME }, item: 'townbynigh' }
	]);

interface GameFile {
	file: { id: string; version: number; name?: string; game?: object };
	item: string;
}

async function addToLibrary(page: Page, games: readonly GameFile[]): Promise<void> {
	await page.addInitScript((added) => {
		const keep = (key: string, value: unknown) => {
			if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(value));
		};
		keep(
			'grim-games:custom-games:v1',
			added.map(({ file }) => file)
		);
		keep(
			'grim-games:workshop:downloads:v1',
			Object.fromEntries(
				added.map(({ file, item }) => [
					item,
					{ kind: 'game', version: file.version, ref: file.id, kept: true }
				])
			)
		);
	}, games);
}
