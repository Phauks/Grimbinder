import { describe, expect, it } from 'vitest';
import type { Character } from '#lib/core/data/index.ts';
import { rulesetById } from '#lib/core/data/ruleset/index.ts';
import { partsAsPlayed } from '#lib/core/data/ruleset/read.ts';
import type { GameParts } from '#lib/core/data/ruleset/types.ts';
import { testGameData } from '#lib/core/testing/game-data.ts';
import { flowPages, type PlayedWith, type SubStep } from './flow-pages.ts';
import { WEREWOLF } from '#lib/core/testing/games/index.ts';
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';

const data = testGameData();
const official = (...ids: string[]) => ids.map((id) => data.byId.get(id as never)!);
const partsOf = (game: string, own: Record<string, unknown> = {}): Partial<GameParts> =>
	partsAsPlayed(
		own,
		(game === 'werewolf' ? WEREWOLF : rulesetById(game)) as unknown as Record<string, unknown>
	);

function pagesOf(
	parts: Partial<GameParts>,
	{ players = 7, ...held }: Partial<PlayedWith> & { players?: number } = {}
) {
	const pages = flowPages(parts, players, { cast: [], scripts: [], rules: [], ...held }, data);
	const page = (id: string) => pages.find((p) => p.id === id)!;
	const ids = (steps: readonly SubStep[]) => steps.map((s) => s.id);
	return {
		pages,
		page,
		ids: (id: string) => ids(page(id).steps),
		step: (id: string, step: string) => page(id).steps.find((s) => s.id === step)!,
		rows: (id: string, step: string) =>
			Object.fromEntries(
				(page(id).steps.find((s) => s.id === step)?.rows ?? []).map((r) => [r.label, r.value])
			),
		night: (which: 'first' | 'other') =>
			page('night').nights!.find((n) => n.id === which)!.steps as SubStep[]
	};
}

const CAST: Character[] = official(
	'barkeep',
	'deputy',
	'saloonowner',
	'impostor',
	'apothecary',
	'outlaw'
);

describe('the pages of How it plays', () => {
	it('come in the order the game is played, named by its own phases', () => {
		expect(pagesOf(partsOf(MAIN_GAME.id)).pages.map((p) => p.title)).toEqual([
			'Set up',
			'Deal',
			'Night',
			'Day',
			'A player dies',
			'Game over'
		]);
		const { pages } = pagesOf(
			partsOf('werewolf', {
				rounds: {
					phases: [{ runs: 'day', name: 'Round {number}' }],
					nightOrder: { first: 'First', other: 'Later' }
				}
			})
		);
		expect(pages.map((p) => p.title)).toEqual([
			'Set up',
			'Deal',
			'Round',
			'A player dies',
			'Game over'
		]);
	});

	it('set up lists the numbers the game keeps for each player, and what they start at', () => {
		const lives = { id: 'lives', name: 'Lives', icon: '❤️', start: 3, most: 5 };
		const playerStats = [{ ...lives, seen: 'everyone', atZero: 'die' }];
		const game = pagesOf(partsOf(MAIN_GAME.id, { playerStats }));
		expect(game.ids('setup')).toContain('player-stats');
		expect(game.rows('setup', 'player-stats')).toEqual({ '❤️ Lives': 'Starts at 3' });
	});

	it('set up lists only what the game uses', () => {
		const clocktower = pagesOf(partsOf(MAIN_GAME.id), { cast: CAST, scripts: ['First Lantern'] });
		expect(clocktower.ids('setup')).toEqual([
			'rules',
			'script',
			'seats',
			'late-players',
			'characters',
			'bluffs'
		]);
		expect(clocktower.step('setup', 'late-players').rows?.map((row) => row.value)).toEqual([
			'Any time',
			'A character of their own type',
			'The host',
			'Yes',
			'Exile, which spends no votes',
			'No'
		]);
		expect(clocktower.step('setup', 'script').line).toBe('First Lantern');
		expect(clocktower.step('setup', 'bluffs').line).toBe('3 not in play, shown to the Beast');
		expect(clocktower.step('setup', 'characters').faces?.cast.map((c) => c.id)).toContain(
			'impostor'
		);

		const werewolf = pagesOf(partsOf('werewolf'), { game: 'Werewolf' });
		expect(werewolf.ids('setup')).toEqual(['rules', 'script', 'seats', 'characters']);
		expect(werewolf.step('setup', 'script').line).toBe('Any script for Werewolf');
		expect(werewolf.step('setup', 'characters').title).toBe('Choose a card for each player');

		// A mode's own number of bluffs, or none.
		const two = pagesOf(partsOf(MAIN_GAME.id), { cast: CAST, bluffs: 2 });
		expect(two.step('setup', 'bluffs').line).toBe('2 not in play, shown to the Beast');
		expect(two.night('first').find((s) => s.id === 'demoninfo')?.night?.text).toContain('2 good');
		expect(pagesOf(partsOf(MAIN_GAME.id), { bluffs: 0 }).ids('setup')).not.toContain('bluffs');
	});

	it('deal says how a mode hands characters out in place of the bag', () => {
		expect(pagesOf(partsOf(MAIN_GAME.id)).ids('deal')).toEqual(['bag', 'draw', 'check']);
		expect(pagesOf(partsOf(MAIN_GAME.id), { assignment: 'draft' }).ids('deal')).toEqual(['draw']);
		expect(
			pagesOf(partsOf(MAIN_GAME.id), { assignment: 'choose-own' }).step('deal', 'draw').line
		).toBe('The bag deals a type, and each player chooses a character');
	});

	it('the night is who wakes, in order, on the first night and on later ones', () => {
		const { night } = pagesOf(partsOf(MAIN_GAME.id), { cast: CAST });
		expect(night('first').map((s) => s.title)).toEqual([
			'Dusk',
			'Henchman info',
			'Beast info',
			'Apothecary',
			'Barkeep',
			'Dawn'
		]);
		expect(night('other').map((s) => s.title)).toEqual([
			'Dusk',
			'Apothecary',
			'Deputy',
			'Outlaw',
			'Dawn'
		]);
		expect(night('first')[3].night?.text).toBeTruthy();
		// Too few players for a team to learn itself.
		expect(
			pagesOf(partsOf(MAIN_GAME.id), { cast: CAST, players: 5 })
				.night('first')
				.map((s) => s.id)
		).not.toContain('minioninfo');
		// A game with no characters yet still says that they wake.
		expect(
			pagesOf(partsOf(MAIN_GAME.id))
				.night('other')
				.map((s) => s.id)
		).toEqual(['dusk', 'wake', 'dawn']);
	});

	it('the day gives its limits, the votes needed and the way back to nominations', () => {
		const clocktower = pagesOf(partsOf(MAIN_GAME.id));
		expect(clocktower.ids('day')).toEqual([
			'talk',
			'nominations',
			'vote',
			'block',
			'another',
			'elimination'
		]);
		expect(clocktower.rows('day', 'nominations')).toEqual({
			'Who nominates': 'The living',
			'Each player': '1 a day',
			Nominated: 'Once a day',
			'On their devices': 'Players nominate'
		});
		expect(clocktower.rows('day', 'vote')).toEqual({
			How: 'One by one',
			'The dead': 'One vote left',
			'Needed, 7 alive': '4 votes'
		});
		expect(clocktower.step('day', 'another').ask).toEqual({ back: 'nominations', loop: 'yes' });
		expect(clocktower.step('day', 'elimination').title).toBe('Execution');

		const werewolf = pagesOf(partsOf('werewolf'), { players: 8 });
		expect(werewolf.step('day', 'enough').ask).toEqual({ back: 'nominations', loop: 'no' });
		expect(werewolf.rows('day', 'vote')['Needed, 8 alive']).toBe('5 votes');
		expect(werewolf.rows('day', 'talk').Who).toBe('The living');
	});

	it('a day the app counts no vote for asks nothing', () => {
		const { ids, step } = pagesOf(partsOf('werewolf', { day: { kind: 'none' }, nominations: {} }));
		expect(ids('day')).toEqual(['talk', 'vote', 'elimination']);
		expect(step('day', 'vote').line).toBe('Moderator runs it by hand');
	});

	it('a death and the end of the game', () => {
		const clocktower = pagesOf(partsOf(MAIN_GAME.id), { cast: CAST });
		expect(clocktower.page('death').steps.map((s) => s.line)).toEqual([
			'Only that they died',
			'They may still talk',
			'One vote left'
		]);
		expect(clocktower.ids('over')).toEqual(['good', 'evil', 'enders']);
		expect(clocktower.step('over', 'enders').faces?.cast.map((c) => c.id)).toEqual([
			'saloonowner',
			'outlaw'
		]);
		expect(pagesOf(partsOf('werewolf')).ids('over')).not.toContain('enders');
	});
});
