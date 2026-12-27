import { describe, expect, it } from 'vitest';
import { movedTo } from '#lib/core/data/ruleset/moved-games.ts';
import { itemFacets, type WorkshopItem } from '#lib/core/workshop/workshop.ts';
import { knownGameId, knownGameOptions } from './known-games.ts';
import { FIRST_GAME } from '#lib/core/data/games/first-game.ts';
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';

const FILES = import.meta.glob<{ id: string; name: string; game: object }>(
	'../../core/testing/games/*.game.json',
	{ eager: true, import: 'default' }
);
const item = (id: string, name: string, more: Partial<WorkshopItem> = {}) =>
	({ id, name, kind: 'game', ...more }) as WorkshopItem;
const WEREWOLF = '8jp6ct4jc3';
const IMPOSTER = '8de87v88hc';

describe('the games someone can say they know', () => {
	it('are those a Storyteller runs, the app’s first', () => {
		const workshop = [
			item(WEREWOLF, 'Werewolf'),
			// Published before the Workshop said who runs a game.
			item(IMPOSTER, 'Imposter'),
			item('new-word-game', 'New word game', { byApp: true }),
			item(FIRST_GAME.item, 'Last Orders')
		];
		expect(knownGameOptions([], workshop)).toEqual([
			{ value: FIRST_GAME.item, label: 'Last Orders' },
			{ value: WEREWOLF, label: 'Werewolf' }
		]);
	});

	it('keep one already chosen while the Workshop can’t be read', () => {
		expect(knownGameOptions([WEREWOLF], [])).toContainEqual({ value: WEREWOLF, label: 'Werewolf' });
	});

	it('say the same as each game’s own file about who runs it', () => {
		for (const { id, game } of Object.values(FILES)) {
			const moved = movedTo(id);
			if (moved) expect(!!moved.byApp, id).toBe(!!itemFacets('game', { id, game }).byApp);
		}
	});
});

describe('a question’s game', () => {
	it('is named as every account knows it, or not at all', () => {
		expect(knownGameId(MAIN_GAME.id)).toBe(FIRST_GAME.item);
		expect(knownGameId('werewolf')).toBe(WEREWOLF);
		expect(knownGameId('wildheart-werewolf')).toBe(WEREWOLF);
		expect(knownGameId('my-own-game')).toBeUndefined();
	});
});
