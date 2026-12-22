import { describe, expect, it } from 'vitest';
import { profileGames } from './profile-games.ts';
import type { WorkshopItem } from './workshop.ts';

const item = (name: string, more: Partial<WorkshopItem> = {}): WorkshopItem => ({
	id: name.toLowerCase().replaceAll(' ', '').padEnd(10, 'x').slice(0, 10),
	kind: 'special-rule',
	name,
	about: '',
	game: 'botc',
	tags: [],
	author: 'Jonah',
	version: 1,
	updated: 0,
	published: 0,
	downloads: 0,
	favourites: 0,
	access: 'everyone',
	needs: [],
	...more
});
const script = (name: string, game = 'botc') => ({ name, game, hash: `#s=1.${name}` });
const names = (id: string) => ({ botc: 'Blood on the Clocktower', werewolf: 'Werewolf' })[id] ?? id;

/** Each section as its game, its items' names and its scripts' names. */
const shown = (items: WorkshopItem[], scripts: ReturnType<typeof script>[]) =>
	profileGames('jonah', items, scripts, names).map((g) => [
		g.game,
		g.items.map((i) => i.name),
		g.scripts.map((s) => s.name)
	]);

describe("a profile's games", () => {
	it('puts items and scripts under their game, by its name, with Any game last', () => {
		expect(
			shown(
				[
					item('Ivy', { kind: 'laurel', game: undefined }),
					item('Silent Dawn', { game: 'werewolf' }),
					item('Dusk Whispers')
				],
				[script('Village of Liars', 'werewolf'), script('Friday Night')]
			)
		).toEqual([
			['botc', ['Dusk Whispers'], ['Friday Night']],
			['werewolf', ['Silent Dawn'], ['Village of Liars']],
			['any', ['Ivy'], []]
		]);
	});

	it('lists only what they published, the most downloaded first', () => {
		expect(
			shown(
				[
					item('Beta', { downloads: 2 }),
					item('Alpha', { downloads: 2 }),
					item('Top', { downloads: 9, author: 'jonah' }),
					item('Not theirs', { author: 'mira' })
				],
				[]
			)
		).toEqual([['botc', ['Top', 'Alpha', 'Beta'], []]]);
	});

	it('shows a script in the Workshop once', () => {
		const items = [item('Friday Night', { kind: 'script' }), item('Whispers')];
		expect(shown(items, [script('Friday Night'), script('Whispers')])).toEqual([
			['botc', ['Friday Night', 'Whispers'], ['Whispers']]
		]);
	});

	it('is empty for someone with nothing', () => {
		expect(shown([], [])).toEqual([]);
	});
});
