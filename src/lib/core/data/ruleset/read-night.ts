/**
 * Reads a one night game's file (Trevor, 2026-12-22, the plan for every game in one format): the
 * header, teams, roles and setup are read by the same checks as every other game's (`read.ts`),
 * and its night, vote and ways to win by `checkNight`. As with an election game
 * (`read-election.ts`), a file must hold together on its own: every check here is something that
 * would leave a table stuck.
 */
import type { SpecValue } from '#lib/core/data/field-spec.ts';
import { parseImageColour } from '#lib/core/data/image-colour.ts';
import { isObject, Issues } from '#lib/core/data/validate.ts';
import { NIGHT_PARTS } from './night-parts.ts';
import { playerCounts, rowAt, typeSpan } from './deal-counts.ts';
import { checkDealing, checkNoPicks, readHeader, readParts, type GameHeader } from './read.ts';

export type NightParts = {
	[K in keyof typeof NIGHT_PARTS]: SpecValue<(typeof NIGHT_PARTS)[K]['spec']>;
};

/** A one night game: its name and where its rules come from, then every part. */
export type NightRules = GameHeader & NightParts;

type Night = NightParts['night'];
export type CardNight = NonNullable<Night['cards']>;
export type DiceNight = NonNullable<Night['dice']>;

/** The most a file may ask of a room, whoever wrote it, well past any published game's. */
const MOST = { players: 20, centre: 10, copies: 20, sides: 12 };

type Add = (key: string, message: string) => void;

/** `raw` as a one night game's file, or every problem found in it. */
export function readNight(
	raw: unknown
): { ok: true; rules: NightRules } | { ok: false; issues: readonly string[] } {
	const issues = new Issues();
	if (!isObject(raw)) {
		issues.add('', 'expected an object');
		return { ok: false, issues: issues.list };
	}
	const { header, rest } = readHeader(raw, issues);
	const parts = readNightParts(rest, '', issues);
	return parts && header
		? { ok: true, rules: { ...header, ...parts } }
		: { ok: false, issues: issues.list };
}

/** A one night game's parts, read under `path` as `readGameParts` reads a board game's. */
export function readNightParts(raw: unknown, path: string, issues: Issues): NightParts | undefined {
	const parts = readParts(NIGHT_PARTS, raw, path, issues, true) as NightParts | undefined;
	if (!parts) return undefined;
	const before = issues.list.length;
	parts.types.forEach(({ imageColour }, i) => {
		const at = `${path ? `${path}.` : ''}types[${i}].imageColour`;
		if (imageColour) parseImageColour(imageColour, at, issues);
	});
	if (issues.list.length > before) return undefined;
	const add: Add = (key, message) => issues.add(path ? `${path}.${key}` : key, message);
	for (const check of [checkSize, checkDealing, checkNight]) {
		check(parts, add);
		if (issues.list.length > before) return undefined;
	}
	return parts;
}

/** A bundled game, which must read cleanly: a problem is a bug in the app's own data. */
export function bundledNight(raw: unknown): NightRules {
	const read = readNight(raw);
	if (!read.ok) throw new Error(`Invalid bundled game:\n${read.issues.join('\n')}`);
	return read.rules;
}

/** Counts within `MOST`, checked first so no later check loops over a huge one. */
function checkSize({ setup, types, night }: NightParts, add: Add): void {
	const most = (key: string, count: number, limit: number) => {
		if (count > limit) add(key, `no more than ${limit}`);
	};
	most('setup.max', setup.max, MOST.players);
	types.forEach((type, i) => most(`types[${i}].most`, type.most ?? 1, MOST.copies));
	if (night.cards) most('night.cards.centre', night.cards.centre, MOST.centre);
	if (night.dice) most('night.dice.sides', night.dice.sides, MOST.sides);
}

/** What the night, the vote and the ways to win must agree on, with the teams and roles. */
function checkNight(game: NightParts, add: Add): void {
	const roles = new Set(game.types.map((t) => t.id));
	const role = (at: string, id: string) => {
		if (!roles.has(id)) add(at, `no type “${id}”`);
	};
	// Everyone votes for someone else, and a role may swap two others.
	if (game.setup.min < 3) add('setup.min', 'must be at least 3');
	const ways = (at: string, list: readonly (readonly object[])[]) =>
		list.forEach((way, i) => {
			if (!way.length) add(`${at}[${i}]`, 'must hold at least one thing');
			way.forEach((condition, n) => {
				for (const [key, id] of Object.entries(condition)) {
					if (key !== 'deaths' && key !== 'own') role(`${at}[${i}][${n}].${key}`, String(id));
				}
			});
		});
	game.alignments.forEach((side, i) => {
		const at = `alignments[${i}]`;
		ways(`${at}.wins`, side.wins ?? []);
		if (side.wins?.length && !side.winLine) add(`${at}.winLine`, 'missing');
		if (side.wins?.length) return;
		if (!game.types.some((t) => t.alignment === side.id && t.alsoWins?.length)) {
			add(`${at}.wins`, 'no way to win');
		}
	});
	game.types.forEach((type, i) => ways(`types[${i}].alsoWins`, type.alsoWins ?? []));
	const { cards, dice } = game.night;
	if (!cards === !dice) {
		add('night', 'must set cards or dice, and not both');
		return;
	}
	if (cards) checkCards(game, cards, { add, role });
	if (dice) checkDice(game, dice, { add, role });
}

interface Checks {
	add: Add;
	role(at: string, id: string): void;
}

/** Enough cards for the largest table, and every role's turn is one the game can play. */
function checkCards(game: NightParts, cards: CardNight, { add, role }: Checks): void {
	const at = 'night.cards';
	if (game.setup.counts) {
		add('setup.counts', 'must be left out: the host picks the cards');
		return;
	}
	const mostOf = new Map(game.types.map((t) => [t.id, t.most ?? 1]));
	const box = [...mostOf.values()].reduce((sum, n) => sum + n, 0);
	if (box < game.setup.max + cards.centre) {
		add('types', `${box} cards, too few for ${game.setup.max} players and the centre`);
	}
	for (const [id, count] of Object.entries(cards.first ?? {})) {
		role(`${at}.first.${id}`, id);
		if (count > (mostOf.get(id) ?? count)) add(`${at}.first.${id}`, 'more than the role’s most');
	}
	game.types.forEach((type, i) => {
		if (type.optional) add(`types[${i}].optional`, 'the host picks the cards, so it has none');
	});
	const woken = cards.wakes.map((w) => w.role);
	cards.wakes.forEach((wake, i) => {
		const path = `${at}.wakes[${i}]`;
		role(`${path}.role`, wake.role);
		if (woken.indexOf(wake.role) !== i) add(`${path}.role`, 'wakes twice');
		wake.sees?.forEach((id, n) => role(`${path}.sees[${n}]`, id));
		if (wake.copies) {
			// It copies the card its target was dealt, so it goes before any card moves, and a
			// second one could copy the first.
			if (i > 0) add(`${path}.copies`, 'must be the first to wake');
			if (mostOf.get(wake.role) !== 1) add(`${path}.copies`, 'only one card may copy');
			if (wake.sees || wake.look || wake.alone || wake.swap || wake.ownCard) {
				add(path, 'acts as the role it copies, so it does nothing else');
			}
		}
		const { look, alone, swap } = wake;
		if (look && !look.player && !look.centre) add(`${path}.look`, 'must set player or centre');
		if (look && alone) add(`${path}.alone`, 'it looks at cards already');
		if ((look?.centre ?? 0) > cards.centre) add(`${path}.look.centre`, 'more than the centre has');
		if ((alone ?? 0) > cards.centre) add(`${path}.alone`, 'more than the centre has');
		if (swap?.sees && swap.with === 'two-others') {
			add(`${path}.swap.sees`, 'it takes no card of its own');
		}
	});
}

/** One taker at every table, and Followers there are players for. */
function checkDice(game: NightParts, dice: DiceNight, { add, role }: Checks): void {
	const at = 'night.dice';
	const { setup } = game;
	if (!setup.counts) {
		add('setup.counts', 'missing');
		return;
	}
	checkNoPicks(setup, add);
	role(`${at}.taker`, dice.taker);
	if (dice.sides < 2) add(`${at}.sides`, 'must be at least 2');
	const taken = typeSpan(setup, dice.taker);
	if (taken?.least !== 1 || taken.most !== 1) {
		add(`setup.counts.${dice.taker}`, 'must be 1 at every table');
	}
	for (const players of playerCounts(setup)) {
		const row = rowAt(setup, players) ?? {};
		game.types.forEach((type, i) => {
			const { optional } = type;
			if (optional && players >= optional.from && !row[optional.instead]) {
				add(`types[${i}].optional.instead`, `none dealt to ${players} players`);
			}
		});
	}
	game.types.forEach((type, i) => {
		if (type.most !== undefined) add(`types[${i}].most`, 'the setup sheet says how many');
		if (!type.optional) return;
		role(`types[${i}].optional.instead`, type.optional.instead);
		if (type.id === dice.taker || type.optional.instead === dice.taker) {
			add(`types[${i}].optional`, 'the taker is always dealt');
		}
	});
	for (const [players, join] of Object.entries(dice.followers?.at ?? {})) {
		if (join.count >= Number(players)) {
			add(`${at}.followers.at.${players}.count`, 'more than the other players');
		}
	}
}
