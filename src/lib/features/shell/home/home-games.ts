/**
 * The games Home shows as tiles (plan M191; Trevor, 2026-12-24, picked "B: Games lead"): games
 * New game can start, so a tile always opens one. Loaded once Home shows, as it reads every
 * game the app has.
 */
import { ICONS_PATH } from '#lib/core/data/icons.ts';
import { rulesetById } from '#lib/core/data/ruleset/index.ts';
import { customGames } from '#lib/features/modes/custom-games.svelte.ts';
import { favouriteGames } from '#lib/features/modes/favourite-games.svelte.ts';
import { gameOptions, ownGameIdOf, ownGameOf } from '#lib/features/modes/game-choice.ts';
import { tableGame, type TableFamily } from '#lib/features/modes/table-games.ts';
import type { IconSlot } from '#lib/ui/icons/catalogue.ts';

export interface HomeGame {
	/** Its value in New game's list, which `playGame` opens. */
	value: string;
	name: string;
	players: { min: number; max: number };
	/** Up to three of its characters' pictures, the middle one largest; none shows `icon`. */
	pictures: readonly string[];
	icon: IconSlot;
}

/** The app's own games that come first: one or two of each kind, so the tiles show the range. */
const FIRST: readonly string[] = [
	'botc',
	'werewolf',
	'mafia',
	'one-night',
	'cheese-thief',
	'crooked-council',
	'imposter',
	'fake-artist',
	'two-rooms'
];

/** Each game's characters to draw, by icon (`static/data/icons`), until games have logos (M180). */
export const PICTURES: Readonly<Record<string, readonly string[]>> = {
	botc: ['tb/fortuneteller', 'tb/imp', 'tb/mayor'],
	werewolf: ['werewolf/seer', 'werewolf/werewolf', 'werewolf/villager'],
	mafia: ['mafia/detective', 'mafia/mafioso', 'mafia/doctor'],
	'ultimate-werewolf': [
		'ultimate-werewolf/seer',
		'ultimate-werewolf/werewolf',
		'ultimate-werewolf/bodyguard'
	],
	'one-night': ['one-night/seer', 'one-night/werewolf', 'one-night/robber'],
	'cheese-thief': ['cheese-thief/sleepyhead', 'cheese-thief/thief', 'cheese-thief/fallmouse']
};

const FAMILY_ICONS: Readonly<Record<TableFamily, IconSlot>> = {
	word: 'hide',
	election: 'vote',
	'one-night': 'night',
	party: 'home'
};
const ICONS: Readonly<Record<string, IconSlot>> = { 'fake-artist': 'pen' };

/** A game file's own characters' pictures, its first three that have one. */
function ownPictures(id: string): string[] {
	const file = customGames.list.find((g) => g.id === id);
	return (file?.characters ?? [])
		.flatMap((entry) => {
			const image = (entry as { image?: unknown }).image;
			const first = Array.isArray(image) ? image[0] : image;
			return typeof first === 'string' && first ? [first] : [];
		})
		.slice(0, 3);
}

function homeGame(value: string): HomeGame | undefined {
	const own = ownGameIdOf(value);
	const table = tableGame(value);
	const board = table ? undefined : own === undefined ? rulesetById(value) : ownGameOf(value);
	const game = table ?? board;
	if (!game) return undefined;
	return {
		value,
		name: game.name,
		players: table ? table.players : board!.setup,
		pictures:
			own === undefined
				? (PICTURES[value] ?? []).map((icon) => `${ICONS_PATH}/${icon}.svg`)
				: ownPictures(own),
		icon: ICONS[value] ?? (table ? FAMILY_ICONS[table.family] : 'grimoire')
	};
}

/**
 * The first `count` games: the ones starred here, then the Library's, then the app's own in
 * `FIRST`'s order, then the rest.
 */
export function homeGames(count: number): HomeGame[] {
	const values = gameOptions().map((option) => option.value);
	const rank = (value: string) => {
		if (favouriteGames.has(value)) return 0;
		if (ownGameIdOf(value) !== undefined) return 1;
		const place = FIRST.indexOf(value);
		return place < 0 ? 2 + FIRST.length : 2 + place;
	};
	return values
		.toSorted((a, b) => rank(a) - rank(b))
		.flatMap((value) => homeGame(value) ?? [])
		.slice(0, count);
}
