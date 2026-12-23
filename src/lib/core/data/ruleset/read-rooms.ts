/**
 * Reads the file of a game of two rooms (Trevor, 2026-12-22, the plan for every game in one
 * format): the header, teams, cards and setup are read by the same checks as every other game's
 * (`read.ts`), and its rooms and rounds here. As with the other games the app runs itself, every
 * check is something that would leave a table stuck.
 */
import type { SpecValue } from '#lib/core/data/field-spec.ts';
import { isObject, Issues } from '#lib/core/data/validate.ts';
import { checkDealing, readHeader, readParts, type GameHeader } from './read.ts';
import { ROOMS_PARTS } from './rooms-parts.ts';

export type RoomsParts = {
	[K in keyof typeof ROOMS_PARTS]: SpecValue<(typeof ROOMS_PARTS)[K]['spec']>;
};

/** A game of two rooms: its name and where its rules come from, then every part. */
export type RoomsRules = GameHeader & RoomsParts;

/** The shortest and longest round, in seconds, in a file or as the host sets it. */
export const ROUND_SECONDS = { min: 10, max: 3600 } as const;

/** The most players a game of two rooms may be for, whoever wrote it. */
export const MOST_PLAYERS = 30;
/** The most rounds one may have. */
export const MOST_ROUNDS = 10;

/** An answer that names no side (`core/two-rooms/`), so no side may have it as its id. */
export const NEITHER = 'none';

type Add = (key: string, message: string) => void;

/** `raw` as the file of a game of two rooms, or every problem found in it. */
export function readRooms(
	raw: unknown
): { ok: true; rules: RoomsRules } | { ok: false; issues: readonly string[] } {
	const issues = new Issues();
	if (!isObject(raw)) {
		issues.add('', 'expected an object');
		return { ok: false, issues: issues.list };
	}
	const { header, rest } = readHeader(raw, issues);
	const parts = readRoomsParts(rest, '', issues);
	return parts && header
		? { ok: true, rules: { ...header, ...parts } }
		: { ok: false, issues: issues.list };
}

/** Its parts, read under `path` as `readGameParts` reads a board game's. */
export function readRoomsParts(raw: unknown, path: string, issues: Issues): RoomsParts | undefined {
	const parts = readParts(ROOMS_PARTS, raw, path, issues, true) as RoomsParts | undefined;
	if (!parts) return undefined;
	const before = issues.list.length;
	const add: Add = (key, message) => issues.add(path ? `${path}.${key}` : key, message);
	for (const check of [checkTable, checkCards, checkPlans]) check(parts, add);
	return issues.list.length > before ? undefined : parts;
}

/** A bundled game, which must read cleanly: a problem is a bug in the app's own data. */
export function bundledRooms(raw: unknown): RoomsRules {
	const read = readRooms(raw);
	if (!read.ok) throw new Error(`Invalid bundled game:\n${read.issues.join('\n')}`);
	return read.rules;
}

/** Enough players for the two who decide the game and one more on each side. */
function checkTable({ alignments, types, setup }: RoomsParts, add: Add): void {
	if (setup.max > MOST_PLAYERS) add('setup.max', `no more than ${MOST_PLAYERS}`);
	else checkDealing({ alignments, types, setup }, add);
	if (setup.counts) add('setup.counts', 'must be left out: the cards say who is dealt');
	if (setup.min < 4) add('setup.min', 'must be at least 4');
	alignments.forEach((side, i) => {
		if (side.id === NEITHER) add(`alignments[${i}].id`, `“${NEITHER}” is no side`);
	});
}

/** The two who decide the game on a side each, a card for everyone else, and a way to win. */
function checkCards({ alignments, types, rooms }: RoomsParts, add: Add): void {
	const { seek, hide } = rooms.meet;
	const card = (id: string) => types.find((type) => type.id === id);
	for (const [key, id] of Object.entries(rooms.meet)) {
		if (!card(id)) add(`rooms.meet.${key}`, `no type “${id}”`);
		else if (card(id)?.dealt) add(`rooms.meet.${key}`, 'always dealt, so it has no `dealt`');
	}
	const sides = [card(seek)?.alignment, card(hide)?.alignment];
	if (!sides[0] || !sides[1]) return;
	if (sides[0] === sides[1]) return add('rooms.meet', 'the two must be on different sides');
	for (const side of sides) {
		const rest = types.filter((type) => type.dealt === 'rest' && type.alignment === side);
		if (rest.length !== 1) add('types', `exactly one of “${side}” must be dealt to the rest`);
	}
	if (types.filter((type) => type.dealt === 'odd').length !== 1)
		add('types', 'exactly one must be dealt when the rest don’t come out even');
	alignments.forEach((side, i) => {
		if (sides.includes(side.id) && !side.winLine) add(`alignments[${i}].winLine`, 'missing');
	});
	types.forEach((type, i) => {
		const at = `types[${i}]`;
		const onSide = sides.includes(type.alignment);
		if (type.dealt === 'rest' && !onSide) add(`${at}.dealt`, 'must be on one of the two sides');
		if (onSide && type.wins) add(`${at}.wins`, 'it wins with its side');
		if (!onSide && !type.wins) add(`${at}.wins`, 'missing');
		for (const [key, id] of Object.entries(type.wins ?? {})) {
			if (key === 'predicts') continue;
			// A card that may not be in play would leave this one with no way to win.
			if (id !== seek && id !== hide)
				add(`${at}.wins.${key}`, 'must be one of the two who decide the game');
		}
	});
}

/** Rounds of their own number each, a table's row in every one, and one any table can play. */
function checkPlans({ setup, rooms }: RoomsParts, add: Add): void {
	const { plans } = rooms;
	if (!plans.length) add('rooms.plans', 'must hold at least one');
	else if ((plans[0].from ?? 0) > setup.min)
		add('rooms.plans[0].from', 'the first is for any number of players');
	const counts = plans.map((plan) => plan.seconds.length);
	plans.forEach(({ from = setup.min, seconds, hostages }, i) => {
		const at = `rooms.plans[${i}]`;
		if (!seconds.length) add(`${at}.seconds`, 'must hold at least one round');
		if (seconds.length > MOST_ROUNDS) add(`${at}.seconds`, `no more than ${MOST_ROUNDS} rounds`);
		if (counts.indexOf(seconds.length) !== i)
			add(`${at}.seconds`, 'another has as many rounds already');
		if (from > setup.max) add(`${at}.from`, 'more than setup.max');
		seconds.forEach((length, round) => {
			if (!roundLengthFits(length))
				add(`${at}.seconds[${round}]`, `from ${ROUND_SECONDS.min} to ${ROUND_SECONDS.max}`);
		});
		if (!hostages.length || hostages[0].from > from)
			add(`${at}.hostages`, `no row for ${from} players`);
		hostages.forEach((row, n) => {
			const path = `${at}.hostages[${n}]`;
			if (n > 0 && row.from <= hostages[n - 1].from)
				add(`${path}.from`, 'must be more than the row before');
			if (row.each.length !== seconds.length) add(`${path}.each`, 'must have one for each round');
			if (row.each.some((count) => !Number.isInteger(count) || count < 1))
				add(`${path}.each`, 'whole numbers from 1');
		});
	});
}

/** Whether a round may last `seconds`: whole seconds, within `ROUND_SECONDS`. */
export const roundLengthFits = (seconds: unknown): boolean =>
	Number.isInteger(seconds) &&
	(seconds as number) >= ROUND_SECONDS.min &&
	(seconds as number) <= ROUND_SECONDS.max;
