/**
 * Changes to a one night game being written (the Game designer, Trevor, 2026-12-22: "The night
 * as a row of role cards"), each taking the game's parts and giving them back changed. A change
 * to one part carries to those that follow from it, so the game still deals and plays: a role
 * taken out wakes no more and wins for no one, and another player count gets its row to deal.
 */
import { filled } from '#lib/core/data/fill-spec.ts';
import { NIGHT_PARTS } from '#lib/core/data/ruleset/night-parts.ts';
import type { CardNight, DiceNight, NightParts } from '#lib/core/data/ruleset/read-night.ts';
import { isObject } from '#lib/core/data/validate.ts';
import {
	countsBetween,
	nearestCount,
	without,
	withoutDealt,
	withSetting
} from '#lib/core/modes/table-edit.ts';
import { NIGHT_GAMES, isNightGame, nightRules, type RoleRule } from './rules.ts';

export type Wake = CardNight['wakes'][number];
type Followers = NonNullable<DiceNight['followers']>;
export type Joining = Followers['at'][string];

/** A game's parts as far as they are written, the rest left blank (`filled`). */
export function draftParts(game: unknown): NightParts {
	const own = isObject(game) ? game : {};
	return {
		alignments: filled(NIGHT_PARTS.alignments.spec, own.alignments),
		types: filled(NIGHT_PARTS.types.spec, own.types),
		setup: filled(NIGHT_PARTS.setup.spec, own.setup),
		night: filled(NIGHT_PARTS.night.spec, own.night),
		vote: filled(NIGHT_PARTS.vote.spec, own.vote)
	};
}

/** One of the app's one night games as a new game's parts, to change from there. */
export function startingParts(id: string): NightParts {
	const { alignments, types, setup, night, vote } = isNightGame(id)
		? nightRules(id)
		: NIGHT_GAMES[0]!;
	return structuredClone({ alignments, types, setup, night, vote });
}

const withCards = (game: NightParts, change: (cards: CardNight) => CardNight): NightParts =>
	game.night.cards ? { ...game, night: { cards: change(game.night.cards) } } : game;
const withDice = (game: NightParts, change: (dice: DiceNight) => DiceNight): NightParts =>
	game.night.dice ? { ...game, night: { dice: change(game.night.dice) } } : game;

// Teams and roles.

export const teamUsed = ({ types }: NightParts, id: string): boolean =>
	types.some((role) => role.alignment === id);

/** Without a role: it wakes and wins no more, and its seats go to another of its team. */
export function withoutRole(game: NightParts, id: string): NightParts {
	const gone = game.types.find((role) => role.id === id);
	const types = game.types
		.filter((role) => role.id !== id)
		.map((role) => {
			const next = withSetting(role, 'alsoWins', waysWithout(role.alsoWins, id));
			return next.optional?.instead === id ? withSetting(next, 'optional', undefined) : next;
		});
	const next: NightParts = {
		...game,
		alignments: game.alignments.map((team) =>
			withSetting(team, 'wins', waysWithout(team.wins, id))
		),
		types
	};
	if (game.setup.kind === 'table') {
		// The taker is one player at every table.
		const others = types.filter((role) => role.id !== game.night.dice?.taker);
		const heir = others.find((role) => role.alignment === gone?.alignment) ?? others[0];
		const counts = withoutDealt(game.setup.counts, id, heir?.id);
		return { ...next, setup: { ...game.setup, counts } };
	}
	return withCards(next, (cards) => ({
		...cards,
		...(cards.first ? { first: without(cards.first, id) } : {}),
		wakes: cards.wakes
			.filter((wake) => wake.role !== id)
			.map((wake) => {
				const sees = wake.sees?.filter((seen) => seen !== id);
				return withSetting(wake, 'sees', sees?.length ? sees : undefined);
			})
	}));
}

/** How many cards of a role there may be; one when undefined. */
export function withMost(game: NightParts, id: string, most: number): NightParts {
	const next: NightParts = {
		...game,
		types: game.types.map((role) =>
			role.id === id ? withSetting(role, 'most', most > 1 ? most : undefined) : role
		)
	};
	return withCards(next, (cards) =>
		(cards.first?.[id] ?? 0) > most ? { ...cards, first: { ...cards.first, [id]: most } } : cards
	);
}

// The table sizes it deals for.

/** Played by from `min` to `max` players; a new count plays as the nearest one does. */
export function withPlayers(game: NightParts, min: number, max: number): NightParts {
	const { setup } = game;
	if (setup.kind === 'free') return { ...game, setup: { ...setup, min, max } };
	const counts = countsBetween(setup.counts, min, max);
	const next = { ...game, setup: { ...setup, min, max, counts } };
	return withDice(next, (dice) => {
		const sizes = Object.keys(counts).map(Number);
		const like = (players: number) => nearestCount(setup.counts, players);
		const two = sizes.filter((players) => dice.two?.includes(like(players)));
		const at = Object.fromEntries(
			sizes.flatMap((players) => {
				const joins = dice.followers?.at[like(players)];
				return joins && joins.count < players ? [[players, joins]] : [];
			})
		);
		return withFollowersAt(withSetting(dice, 'two', two.length ? two : undefined), at);
	});
}

/** How many of a role the cards setup starts with; none leaves it out. */
export const withFirst = (game: NightParts, role: string, count: number): NightParts =>
	withCards(game, (cards) => {
		const first: Record<string, number> = { ...cards.first, [role]: count };
		if (!count) delete first[role];
		return withSetting(cards, 'first', Object.keys(first).length ? first : undefined);
	});

// A night of cards.

/** Another number of cards in the centre; no role looks at more of them than there are. */
export const withCentre = (game: NightParts, centre: number): NightParts =>
	withCards(game, (cards) => ({
		...cards,
		centre,
		wakes: cards.wakes.map((wake) => ({
			...wake,
			...(wake.look?.centre
				? { look: { ...wake.look, centre: Math.min(wake.look.centre, centre) } }
				: {}),
			...(wake.alone ? { alone: Math.min(wake.alone, centre) } : {})
		}))
	}));

/** Whether the role at `from` in the order can go `by` places on: a role that copies is first. */
export function canMove({ wakes }: CardNight, from: number, by: number): boolean {
	const other = wakes[from + by];
	return !!wakes[from] && !!other && !wakes[from].copies && !other.copies;
}

export const withMoved = (game: NightParts, from: number, by: number): NightParts =>
	withCards(game, (cards) => {
		if (!canMove(cards, from, by)) return cards;
		const wakes = [...cards.wakes];
		wakes.splice(from + by, 0, ...wakes.splice(from, 1));
		return { ...cards, wakes };
	});

/** The role wakes, last of all, or sleeps the night through. */
export const withWaking = (game: NightParts, role: string, wakes: boolean): NightParts =>
	withCards(game, (cards) => {
		const others = cards.wakes.filter((wake) => wake.role !== role);
		return { ...cards, wakes: wakes ? [...others, { role }] : others };
	});

/** One role's night, changed. */
const withWake = (game: NightParts, role: string, change: (wake: Wake) => Wake): NightParts =>
	withCards(game, (cards) => ({
		...cards,
		wakes: cards.wakes.map((wake) => (wake.role === role ? change(wake) : wake))
	}));

/** The roles whose players it learns; with none, no one is awake with it to be alone from. */
export const withSees = (game: NightParts, role: string, sees: readonly string[]): NightParts =>
	withWake(game, role, (wake) =>
		sees.length
			? { ...wake, sees }
			: withSetting(withSetting(wake, 'sees', undefined), 'alone', undefined)
	);

export const LOOKS = ['none', 'player', 'centre', 'either'] as const;
export type LookKind = (typeof LOOKS)[number];

export function lookKind({ look }: Wake): LookKind {
	if (look?.player) return look.centre ? 'either' : 'player';
	return look?.centre ? 'centre' : 'none';
}

/** The centre cards a role looks at, whether always or only when awake alone; 0 for none. */
export const centreSeen = ({ look, alone }: Wake): number => look?.centre ?? alone ?? 0;

/** What the role may look at; a role that looks at cards anyway does no more for being alone. */
export const withLook = (game: NightParts, role: string, kind: LookKind): NightParts =>
	withWake(game, role, (wake) => {
		if (kind === 'none') return withSetting(wake, 'look', undefined);
		const look = {
			...(kind === 'centre' ? {} : { player: true as const }),
			...(kind === 'player' ? {} : { centre: centreSeen(wake) || 1 })
		};
		return withSetting({ ...wake, look }, 'alone', undefined);
	});

/** Awake alone, the role may look at a centre card. */
export const withAlone = (game: NightParts, role: string, on: boolean): NightParts =>
	withWake(game, role, (wake) => withSetting(wake, 'alone', on ? 1 : undefined));

/** How many centre cards the role looks at, where it looks at any. */
export const withCentreSeen = (game: NightParts, role: string, count: number): NightParts =>
	withWake(game, role, (wake) => {
		if (wake.look?.centre) return { ...wake, look: { ...wake.look, centre: count } };
		return wake.alone ? { ...wake, alone: count } : wake;
	});

type Swap = NonNullable<Wake['swap']>;

/** What the role swaps, keeping what it already may of the last swap; none when undefined. */
export const withSwap = (
	game: NightParts,
	role: string,
	swaps: Swap['with'] | undefined
): NightParts =>
	withWake(game, role, (wake) => {
		if (!swaps) return withSetting(wake, 'swap', undefined);
		const swap = { ...wake.swap, with: swaps };
		// Two others' cards leave it none it took to see.
		return { ...wake, swap: swaps === 'two-others' ? withSetting(swap, 'sees', undefined) : swap };
	});

export const withSwapSetting = (
	game: NightParts,
	role: string,
	setting: 'optional' | 'sees',
	on: boolean
): NightParts =>
	withWake(game, role, (wake) =>
		wake.swap ? { ...wake, swap: withSetting(wake.swap, setting, on || undefined) } : wake
	);

export const withOwnCard = (game: NightParts, role: string, on: boolean): NightParts =>
	withWake(game, role, (wake) => withSetting(wake, 'ownCard', on || undefined));

/** The role copies another's card: one card only, first of all, and nothing else of its own. */
export function withCopies(game: NightParts, role: string, on: boolean): NightParts {
	if (!on) return withWake(game, role, (wake) => withSetting(wake, 'copies', undefined));
	return withCards(withMost(game, role, 1), (cards) => ({
		...cards,
		wakes: [{ role, copies: true }, ...cards.wakes.filter((wake) => wake.role !== role)]
	}));
}

// A night of dice.

/** The role that takes: one player at every table, so the two roles trade their seats. */
export function withTaker(game: NightParts, taker: string): NightParts {
	const { setup } = game;
	const last = game.night.dice?.taker;
	if (setup.kind !== 'table' || !last || last === taker) return game;
	const counts = Object.fromEntries(
		Object.entries(setup.counts).map(([players, row]) => {
			const left = { ...row, [taker]: row[last] ?? 1, [last]: row[taker] ?? 0 };
			return [players, left[last] ? left : without(left, last)];
		})
	);
	const next: NightParts = {
		...game,
		setup: { ...setup, counts },
		// The taker is always dealt, so no role is in its place.
		types: game.types.map((role) =>
			role.id === taker || role.optional?.instead === taker
				? withSetting(role, 'optional', undefined)
				: role
		)
	};
	return withDice(next, (dice) => ({ ...dice, taker }));
}

/** Whether everyone rolls two dice at this many players. */
export const withTwoDice = (game: NightParts, players: number, on: boolean): NightParts =>
	withDice(game, (dice) => {
		const others = (dice.two ?? []).filter((n) => n !== players);
		const two = on ? [...others, players].sort((a, b) => a - b) : others;
		return withSetting(dice, 'two', two.length ? two : undefined);
	});

const withFollowersAt = (dice: DiceNight, at: Followers['at']): DiceNight =>
	withSetting(
		dice,
		'followers',
		dice.followers && Object.keys(at).length ? { ...dice.followers, at } : undefined
	);

/** How many join the taker at this many players, and how; no one with a count of 0. */
export const withJoining = (
	game: NightParts,
	players: number,
	joining: Joining,
	/** What they are called, when no table had any. */
	words: Omit<Followers, 'at'>
): NightParts =>
	withDice(game, (dice) => {
		const followers = dice.followers ?? { ...words, at: {} };
		const at: Record<number, Joining> = { ...followers.at, [players]: joining };
		if (!joining.count) delete at[players];
		return withFollowersAt({ ...dice, followers }, at);
	});

// Ways to win.

type Ways = NonNullable<NightParts['alignments'][number]['wins']>;
type RoleWays = NonNullable<RoleRule['alsoWins']>;
export type Condition = RoleWays[number][number];

/** Everything a way to win may ask, and whether it asks it of a role. */
export const CONDITIONS = {
	dies: true,
	noneDie: true,
	inPlay: true,
	notInPlay: true,
	someDies: false,
	noOneDies: false,
	ownDies: false,
	ownLives: false
} as const satisfies Record<string, boolean>;
export type ConditionKind = keyof typeof CONDITIONS;

/** Only a role's own way to win asks what became of the player. */
export const isOwn = (kind: ConditionKind): boolean => kind === 'ownDies' || kind === 'ownLives';

export function conditionOf(condition: Condition): { kind: ConditionKind; role?: string } {
	if ('own' in condition) return { kind: condition.own === 'dies' ? 'ownDies' : 'ownLives' };
	if ('deaths' in condition)
		return { kind: condition.deaths === 'some' ? 'someDies' : 'noOneDies' };
	const [kind, role] = Object.entries(condition)[0] as [ConditionKind, string];
	return { kind, role };
}

export function conditionFor(kind: ConditionKind, role: string): Condition {
	switch (kind) {
		case 'ownDies':
			return { own: 'dies' };
		case 'ownLives':
			return { own: 'lives' };
		case 'someDies':
			return { deaths: 'some' };
		case 'noOneDies':
			return { deaths: 'none' };
		default:
			return { [kind]: role } as Condition;
	}
}

/** Whose way to win it is: every player of a team's, or one role's own. */
export interface WinOwner {
	of: 'team' | 'role';
	id: string;
}

/** A team's ways to win, or a role's own; none left out of the file. */
export function withWays(
	game: NightParts,
	{ of, id }: WinOwner,
	ways: RoleWays,
	/** What the table reads as the team wins, when it had no way to. */
	winLine = ''
): NightParts {
	const kept = ways.filter((way) => way.length);
	const list = kept.length ? kept : undefined;
	if (of === 'role')
		return {
			...game,
			types: game.types.map((role) => (role.id === id ? withSetting(role, 'alsoWins', list) : role))
		};
	return {
		...game,
		alignments: game.alignments.map((team) =>
			team.id === id
				? {
						...withSetting(team, 'wins', list as Ways | undefined),
						...(list && !team.winLine ? { winLine } : {})
					}
				: team
		)
	};
}

/**
 * The ways to win with a role gone from the game: what asks that it is out of play or lives is
 * always so, and what asks that it dies or is in play never is.
 */
function waysWithout<W extends readonly (readonly Condition[])[]>(
	ways: W | undefined,
	id: string
): W | undefined {
	const left = (ways ?? []).flatMap((way) => {
		const asks = way.map(conditionOf);
		if (asks.some((c) => c.role === id && (c.kind === 'dies' || c.kind === 'inPlay'))) return [];
		const kept = way.filter((_, i) => asks[i]!.role !== id);
		return kept.length ? [kept] : [];
	});
	return left.length ? (left as unknown as W) : undefined;
}

/**
 * Cards for this many players and the centre: those setup starts with, then the roles in order,
 * as many of each as the game has.
 */
export function handFor(game: NightParts, players: number): Record<string, number> {
	const hand: Record<string, number> = {};
	let left = players + (game.night.cards?.centre ?? 0);
	const take = (role: string, count: number) => {
		const taken = Math.min(count, left);
		if (taken > 0) hand[role] = (hand[role] ?? 0) + taken;
		left -= Math.max(0, taken);
	};
	for (const [role, count] of Object.entries(game.night.cards?.first ?? {})) take(role, count);
	for (const { id, most = 1 } of game.types) take(id, most - (hand[id] ?? 0));
	return hand;
}
