/**
 * The games Home shows as tiles (plan M191; Trevor, 2026-12-24, picked "B: Games lead"): games
 * New game can start, and those that left the app for the Workshop, which open their page there
 * until this device has them. Loaded once Home shows, as it reads every game the app has.
 */
import { ICONS_PATH } from '#lib/core/data/icons.ts';
import { FIRST_GAME } from '#lib/core/data/games/first-game.ts';
import { rulesetById } from '#lib/core/data/ruleset/index.ts';
import { movedGame, movedItemId } from '#lib/core/data/ruleset/moved-games.ts';
import { tableKindOf, type TableKindId } from '#lib/core/data/ruleset/table-kinds.ts';
import { customGames } from '#lib/features/modes/custom-games.svelte.ts';
import { favouriteGames } from '#lib/features/modes/favourite-games.svelte.ts';
import {
	FIRST_CHOICE,
	gameOptions,
	ownGameIdOf,
	ownGameOf,
	playersOfGame
} from '#lib/features/modes/game-choice.ts';
import { tableGame, type PlayerRange } from '#lib/features/modes/table-games.ts';
import type { IconSlot } from '#lib/ui/icons/catalogue.ts';

export interface HomeGame {
	/** Its value in New game's list, which `playGame` opens. */
	value: string;
	name: string;
	players: PlayerRange;
	/** Up to three of its characters' pictures, the middle one largest; none shows `icon`. */
	pictures: readonly string[];
	icon: IconSlot;
	/** Its Workshop item, for a game this device hasn't got: the tile opens its page. */
	item?: string;
}

/** The games that come first, by the id the app had them under: one or two of each kind. */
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
	'one-night': ['before-sunup/tracker', 'before-sunup/outlaw', 'before-sunup/pickpocket'],
	'cheese-thief': ['pie-thief/farmhand', 'pie-thief/thief', 'pie-thief/patsy'],
	'ultimate-werewolf': ['bar-the-doors/seer', 'bar-the-doors/werewolf', 'bar-the-doors/settler'],
	'last-orders': ['last-orders/hotelier', 'last-orders/oldfriend', 'last-orders/cardcounter']
};

/** How many play each game that left the app, as its Workshop file says. */
const MOVED_PLAYERS: Readonly<Record<string, PlayerRange>> = {
	werewolf: { min: 6, max: 15 },
	mafia: { min: 6, max: 15 },
	'one-night': { min: 3, max: 10 },
	'cheese-thief': { min: 4, max: 8 },
	'crooked-council': { min: 5, max: 10 },
	imposter: { min: 3, max: 20 },
	'fake-artist': { min: 3, max: 20 },
	'two-rooms': { min: 6, max: 30 }
};

const KIND_ICONS: Readonly<Record<TableKindId, IconSlot>> = {
	election: 'vote',
	'one-night': 'night',
	word: 'hide',
	ask: 'hide',
	place: 'hide',
	bluff: 'hide',
	quick: 'hide',
	rooms: 'home'
};
/** The icon of a game that left the app and has no pictures. */
const MOVED_ICONS: Readonly<Record<string, IconSlot>> = {
	'crooked-council': KIND_ICONS.election,
	'dry-county': KIND_ICONS.bluff,
	imposter: KIND_ICONS.word,
	'crossed-wires': KIND_ICONS.word,
	'fools-gold': KIND_ICONS.bluff,
	insider: KIND_ICONS.ask,
	werewords: 'night',
	spyfall: KIND_ICONS.place,
	'heads-up': KIND_ICONS.quick,
	'fake-artist': 'pen',
	'two-rooms': KIND_ICONS.rooms
};

/** Workshop games that were never in the app, by item, and what `PICTURES` calls each. */
const WORKSHOP_GAMES: Readonly<Record<string, string>> = { f82v5fq3hi: 'last-orders' };

/** A game file's own characters' pictures, or its roles', its first three that have one. */
function ownPictures(id: string): string[] {
	const file = customGames.all.find((g) => g.id === id);
	const characters = file && 'characters' in file ? file.characters : undefined;
	const roles = file && 'types' in file.game ? file.game.types : [];
	return (characters ?? roles ?? [])
		.flatMap((entry) => {
			const image = (entry as { image?: unknown }).image;
			const first = Array.isArray(image) ? image[0] : image;
			return typeof first === 'string' && first ? [first] : [];
		})
		.slice(0, 3);
}

/** What a game in the Library shows when it has no pictures: its kind's icon. */
function ownIcon(id: string | undefined): IconSlot {
	const kind = tableKindOf(customGames.tables.find((g) => g.id === id)?.game);
	return kind ? KIND_ICONS[kind] : 'grimoire';
}

const appPictures = (id: string) => (PICTURES[id] ?? []).map((icon) => `${ICONS_PATH}/${icon}.svg`);

/** What stands for a Workshop game that has no logo: its characters, or an icon. */
export function workshopGameArt(item: string): Pick<HomeGame, 'pictures' | 'icon'> {
	const id = WORKSHOP_GAMES[item] ?? movedItemId(item) ?? '';
	return { pictures: appPictures(id), icon: MOVED_ICONS[id] ?? 'grimoire' };
}

/** A game that left the app, while the Library hasn't got it. */
function workshopGame(id: string): HomeGame | undefined {
	const moved = movedGame(id);
	const players = MOVED_PLAYERS[id];
	if (!moved || !players || customGames.all.some((g) => g.id === moved.id)) return undefined;
	const { name, item } = moved;
	const icon = MOVED_ICONS[id] ?? 'grimoire';
	return { value: id, name, players, pictures: appPictures(id), icon, item };
}

function homeGame(value: string): HomeGame | undefined {
	// Shown before its file loads, which Home never waits for.
	if (value === FIRST_CHOICE)
		return {
			value,
			name: FIRST_GAME.name,
			players: playersOfGame(value) ?? FIRST_GAME.players,
			pictures: appPictures('last-orders'),
			icon: 'grimoire'
		};
	const own = ownGameIdOf(value);
	const table = tableGame(value);
	const board = table ? undefined : own === undefined ? rulesetById(value) : ownGameOf(value);
	const game = table ?? board;
	const players = playersOfGame(value);
	if (!game || !players) return undefined;
	return {
		value,
		name: game.name,
		players,
		pictures: own === undefined ? appPictures(value) : ownPictures(own),
		icon: ownIcon(own)
	};
}

/**
 * The first `count` games: the ones starred here, the one New game opens on, then the Library's, then `FIRST` in its order,
 * then the rest.
 */
export function homeGames(count: number): HomeGame[] {
	const values = gameOptions().map((option) => option.value);
	const rank = (value: string) => {
		if (favouriteGames.has(value)) return 0;
		if (value === FIRST_CHOICE) return 1;
		if (ownGameIdOf(value) !== undefined) return 2;
		const place = FIRST.indexOf(value);
		return place < 0 ? 3 + FIRST.length : 3 + place;
	};
	return [
		...values.flatMap((value) => homeGame(value) ?? []),
		...FIRST.flatMap((id) => workshopGame(id) ?? [])
	]
		.toSorted((a, b) => rank(a.value) - rank(b.value))
		.slice(0, count);
}
