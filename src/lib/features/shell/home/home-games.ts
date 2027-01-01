/**
 * The games Home shows as tiles (plan M191; Trevor, 2026-12-24, picked "B: Games lead"): games
 * New game can start, and those that left the app for the Workshop, which open their page there
 * until this device has them. Loaded once Home shows, as it reads every game the app has.
 */
import { FIRST_GAME } from '#lib/core/data/games/first-game.ts';
import { rulesetById } from '#lib/core/data/ruleset/index.ts';
import { movedGame } from '#lib/core/data/ruleset/moved-games.ts';
import { tableKindOf, type TableKindId } from '#lib/core/data/ruleset/table-kinds.ts';
import { closeUpOf } from '#lib/core/workshop/close-up.ts';
import type { CloseUp } from '#lib/core/workshop/close-up-kinds.ts';
import { FIRST_GAME_CLOSE_UP } from '#lib/core/workshop/first-game-close-up.ts';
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
	/** What its tile shows of it in play; a Workshop game's is fetched. */
	closeUp?: CloseUp;
	/** Shown when it has no close-up, or one on its way can't be had. */
	icon: IconSlot;
	/** Its Workshop item, for a game this device hasn't got: the tile opens its page. */
	item?: string;
}

/** The games that come first, by the id the app had them under: one or two of each kind. */
const FIRST: readonly string[] = [
	'werewolf',
	'mafia',
	'one-night',
	'cheese-thief',
	'crooked-council',
	'imposter',
	'fake-artist',
	'two-rooms'
];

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
	trick: 'deal',
	rooms: 'home'
};
/** The icon of a game that left the app, until its close-up is here. */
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

/** Each game file's close-up, picked out once: Home asks again whenever it opens. */
const picked = new WeakMap<object, CloseUp | undefined>();
function ownCloseUp(id: string): CloseUp | undefined {
	const file = customGames.all.find((g) => g.id === id);
	if (!file) return undefined;
	if (!picked.has(file)) picked.set(file, closeUpOf('game', file));
	return picked.get(file);
}

/** What a game in the Library shows when it can't be drawn: its kind's icon. */
function ownIcon(id: string | undefined): IconSlot {
	const kind = tableKindOf(customGames.tables.find((g) => g.id === id)?.game);
	return kind ? KIND_ICONS[kind] : 'grimoire';
}

/** A game that left the app, while the Library hasn't got it. */
function workshopGame(id: string): HomeGame | undefined {
	const moved = movedGame(id);
	const players = MOVED_PLAYERS[id];
	if (!moved || !players || customGames.all.some((g) => g.id === moved.id)) return undefined;
	const { name, item } = moved;
	const icon = MOVED_ICONS[id] ?? 'grimoire';
	return { value: id, name, players, icon, item };
}

function homeGame(value: string): HomeGame | undefined {
	// Shown before its file loads, which Home never waits for.
	if (value === FIRST_CHOICE)
		return {
			value,
			name: FIRST_GAME.name,
			players: playersOfGame(value) ?? FIRST_GAME.players,
			closeUp: FIRST_GAME_CLOSE_UP,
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
		closeUp: own === undefined ? undefined : ownCloseUp(own),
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
