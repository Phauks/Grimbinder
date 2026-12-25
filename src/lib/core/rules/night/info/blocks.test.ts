/**
 * The `learns` building blocks (M60): a custom character that writes its information as a
 * count, players shown or a yes/no gets the same picker as the official character it copies,
 * and can ask what no official character does. Rules sources:
 * - Piano Player (evil among the alive neighbours)
 * - Card Counter (pairs of evil neighbours)
 * - Hotelier (three players, exactly one evil)
 * - Card Reader (yes if either is the Demon or the
 *   red herring)
 * - Barkeep (two players, one a Townsfolk, shown
 *   which), /Telegraph Operator (a player's character), /Matchmaker (whether two players are the same
 *   alignment), /Village_Idiot (a player's alignment), /Weathervane (the closest evil player's
 *   direction), /Surveyor (steps from the Demon to its nearest Minion), /High_Priestess (a
 *   player the Storyteller picks), /Retired Ranger (a pair, at least one the Demon that killed it):
 *   the blocks added in M78.
 */
import { describe, expect, it } from 'vitest';
import { parseCharacter } from '#lib/core/data/parse.ts';
import { parseCharacterRules } from '#lib/core/data/character-rules.ts';
import { Issues } from '#lib/core/data/validate.ts';
import type { Character } from '#lib/core/data/types.ts';
import { castWith, testCharacters as characters } from '#lib/core/model/fixtures.test-support.ts';
import { infoPicker } from './picker.ts';

function custom(learns: Record<string, unknown>, reminders: string[] = []): Character {
	const issues = new Issues();
	const c = parseCharacter(
		{
			id: 'lamplighter',
			name: 'Lamplighter',
			team: 'townsfolk',
			ability: 'x',
			reminders,
			rules: { learns }
		},
		'[0]',
		issues,
		{ strict: false, scriptFields: true }
	)!;
	expect(issues.list).toEqual([]);
	return c;
}

/** The picker of `official` in seat 0, and of a custom character with `learns` there. */
function both(official: string, learns: Record<string, unknown>, cast: string[]) {
	const lamp = custom(learns);
	const all = new Map([...characters, [lamp.id, lamp]]);
	const { game, seats } = castWith({ characters: all })([official, ...cast]);
	const theirs = infoPicker(game, seats[0], official, all)!;
	const seated = { ...game, seats: { ...game.seats } };
	seated.seats[seats[0]] = { ...game.seats[seats[0]], characterId: lamp.id };
	const mine = infoPicker(seated, seats[0], lamp.id, all)!;
	return { theirs, mine, seats };
}

const same = (a: ReturnType<typeof infoPicker>, b: ReturnType<typeof infoPicker>) => {
	expect(b?.kind).toBe(a?.kind);
	expect(b?.seatCount).toBe(a?.seatCount);
	expect(b?.options).toEqual(a?.options);
	expect(b?.range).toEqual(a?.range);
};

describe('learns building blocks', () => {
	it('a count of the alive neighbours who are evil is the Piano Player', () => {
		const { theirs, mine } = both(
			'pianoplayer',
			{ measure: 'count', scope: 'alive-neighbours', alignment: 'evil' },
			['outlaw', 'cardcounter', 'apothecary', 'hiredhand']
		);
		same(theirs, mine);
		// Its neighbours are the Outlaw and the Hired Hand.
		expect(mine.options).toEqual([{ seats: [], number: 1 }]);
	});

	it('a count of neighbour pairs who are both evil is the Card Counter', () => {
		const { theirs, mine } = both(
			'cardcounter',
			{ measure: 'count', scope: 'neighbour-pairs', alignment: 'evil' },
			['outlaw', 'apothecary', 'pianoplayer', 'hiredhand']
		);
		same(theirs, mine);
		expect(mine.options).toEqual([{ seats: [], number: 1 }]);
	});

	it('three players shown, exactly one evil, is the Hotelier', () => {
		const { theirs, mine } = both(
			'hotelier',
			{ measure: 'players', choose: 3, matching: 1, alignment: 'evil' },
			['outlaw', 'cardcounter', 'pianoplayer', 'hiredhand']
		);
		same(theirs, mine);
	});

	it('counts what no official character does: the Outsiders among the alive neighbours', () => {
		const lamp = custom({ measure: 'count', scope: 'alive-neighbours', types: ['outsider'] });
		const all = new Map([...characters, [lamp.id, lamp]]);
		const { game, seats } = castWith({ characters: all })([
			lamp.id,
			'hiredhand',
			'cardcounter',
			'outlaw',
			'folkhero'
		]);
		const picker = infoPicker(game, seats[0], lamp.id, all)!;
		expect(picker).toMatchObject({ kind: 'number', measure: 'count', highest: 2 });
		expect(picker.options).toEqual([{ seats: [], number: 2 }]);
	});

	it('a yes if either chosen player is the Demon or carries its token is the Card Reader', () => {
		const lamp = custom({ measure: 'any-of', choose: 2, self: true, types: ['demon'] });
		const all = new Map([...characters, [lamp.id, lamp]]);
		const { game, seats } = castWith({ characters: all })([
			lamp.id,
			'outlaw',
			'cardcounter',
			'pianoplayer'
		]);
		const picker = infoPicker(game, seats[0], lamp.id, all)!;
		expect(picker).toMatchObject({ kind: 'yes-no', seatCount: 2 });
		const yes = picker.options.filter((o) => o.yes).map((o) => o.seats);
		expect(yes).toEqual([
			[seats[0], seats[1]],
			[seats[1], seats[2]],
			[seats[1], seats[3]]
		]);
	});
});

describe('learns building blocks added in M78', () => {
	const cast = ['outlaw', 'cardcounter', 'apothecary', 'hiredhand', 'pianoplayer'];

	it('two players, at least one the Demon that killed it, is the Retired Ranger', () => {
		const { theirs, mine } = both(
			'retiredranger',
			{ measure: 'players', choose: 2, matching: 1, atLeast: true, types: ['demon'], killer: true },
			cast
		);
		same(theirs, mine);
		expect(mine.options.every((o) => o.seats.length === 2)).toBe(true);
	});

	it('`atLeast` shows pairs where both may match, which no official character does', () => {
		const lamp = custom({
			measure: 'players',
			choose: 2,
			matching: 1,
			atLeast: true,
			alignment: 'evil'
		});
		const all = new Map([...characters, [lamp.id, lamp]]);
		const { game, seats } = castWith({ characters: all })([
			lamp.id,
			'outlaw',
			'apothecary',
			'cardcounter'
		]);
		const picker = infoPicker(game, seats[0], lamp.id, all)!;
		const pairs = picker.options.map((o) => [...o.seats].sort());
		expect(pairs).toContainEqual([seats[1], seats[2]].sort());
		expect(pairs).not.toContainEqual([seats[0], seats[3]].sort());
	});

	it('a `character` of two players, one a Townsfolk, is the Barkeep', () => {
		const { theirs, mine } = both(
			'barkeep',
			{ measure: 'character', choose: 2, types: ['townsfolk'] },
			cast
		);
		same(theirs, mine);
		expect(mine).toMatchObject({ kind: 'pair-character', characterType: 'townsfolk' });
	});

	it('a `character` of one player, any of them, is the Telegraph Operator', () => {
		const { theirs, mine, seats } = both(
			'telegraphoperator',
			{ measure: 'character', choose: 1, self: true },
			cast
		);
		expect(mine).toMatchObject({ kind: theirs.kind, seatCount: theirs.seatCount });
		// The waking player is shown as their own character, which differs between the two.
		const others = (p: typeof mine) => p.options.filter((o) => o.seats[0] !== seats[0]);
		expect(others(mine)).toEqual(others(theirs));
		expect(mine.options.map((o) => o.seats[0])).toEqual(theirs.options.map((o) => o.seats[0]));
		expect(mine.characterType).toBeUndefined();
	});

	it('`same` of two players is the Matchmaker', () => {
		const { theirs, mine } = both('matchmaker', { measure: 'same', choose: 2 }, cast);
		same(theirs, mine);
	});

	it('an `alignment` of one player is the Tumbleweed', () => {
		const { theirs, mine } = both(
			'tumbleweed',
			{ measure: 'alignment', choose: 1, self: true },
			cast
		);
		same(theirs, mine);
		expect(mine.answer).toBe('alignment');
	});

	it('the `direction` of the closest evil player is the Weathervane', () => {
		const { theirs, mine } = both('weathervane', { measure: 'direction', alignment: 'evil' }, cast);
		same(theirs, mine);
		expect(mine.answer).toBe('direction');
	});

	it('the `distance` from the Demon to a Minion is the Surveyor', () => {
		const { theirs, mine } = both(
			'surveyor',
			{ measure: 'distance', types: ['demon'], to: ['minion'] },
			cast
		);
		same(theirs, mine);
		expect(mine).toMatchObject({ highest: 3, lowest: 1 });
	});

	it('a `storyteller` pick of one player is the Advice Columnist', () => {
		const { theirs, mine } = both('advicecolumnist', { measure: 'storyteller', choose: 1 }, cast);
		same(theirs, mine);
		expect(mine.mustBeFalse).toBeUndefined();
	});

	it('measures what no official character does: steps from the Demon to the nearest Outsider', () => {
		const lamp = custom({ measure: 'distance', types: ['demon'], to: ['outsider'] });
		const all = new Map([...characters, [lamp.id, lamp]]);
		const { game, seats } = castWith({ characters: all })([
			lamp.id,
			'outlaw',
			'cardcounter',
			'pianoplayer',
			'hiredhand'
		]);
		const picker = infoPicker(game, seats[0], lamp.id, all)!;
		// The Outlaw sits at 1, the Hired Hand at 4: 2 steps through the Lamplighter's seat.
		expect(picker).toMatchObject({ kind: 'number', measure: 'distance' });
		expect(picker.options).toEqual([{ seats: [], number: 2 }]);
	});

	it('shows an evil player’s character, which no official character does', () => {
		const lamp = custom({ measure: 'character', choose: 1, alignment: 'evil' });
		const all = new Map([...characters, [lamp.id, lamp]]);
		const { game, seats } = castWith({ characters: all })([
			lamp.id,
			'outlaw',
			'cardcounter',
			'apothecary'
		]);
		const picker = infoPicker(game, seats[0], lamp.id, all)!;
		expect(picker.options.map((o) => [o.seats, o.characterId])).toEqual([
			[[seats[1]], 'outlaw'],
			[[seats[3]], 'apothecary']
		]);
	});
});

describe('reading a building block', () => {
	const parse = (learns: unknown) => {
		const issues = new Issues();
		return { rules: parseCharacterRules({ learns }, 'rules', issues, []), issues: issues.list };
	};

	it('expands an official name to its block, keeping the name', () => {
		expect(parse({ measure: 'evil-alive-neighbours' }).rules?.learns).toEqual({
			measure: 'count',
			scope: 'alive-neighbours',
			alignment: 'evil',
			preset: 'evil-alive-neighbours'
		});
	});

	it('needs who matches, how many are chosen, and a scope that fits', () => {
		expect(parse({ measure: 'count', scope: 'everyone' }).issues).toEqual([
			'rules.learns: needs who matches: `alignment`, `types`, `woke`, `token` or `differsFromToken`'
		]);
		expect(parse({ measure: 'players', alignment: 'evil' }).issues).toEqual([
			'rules.learns.choose: missing'
		]);
		expect(
			parse({ measure: 'players', scope: 'alive-neighbours', choose: 1, alignment: 'evil' }).issues
		).toEqual([
			'rules.learns.choose: not with scope `alive-neighbours`',
			'rules.learns.scope: only a `count` takes a scope'
		]);
		expect(parse({ measure: 'players', choose: 2, matching: 3, alignment: 'evil' }).issues).toEqual(
			['rules.learns.matching: more than are shown']
		);
		expect(parse({ measure: 'chosen-alignment', scope: 'everyone' }).issues).toEqual([
			'rules.learns.scope: only a `count` takes a scope'
		]);
		expect(parse({ measure: 'distance', types: ['demon'] }).issues).toEqual([
			'rules.learns.to: missing'
		]);
		expect(parse({ measure: 'direction', choose: 1, alignment: 'evil' }).issues).toEqual([
			'rules.learns.choose: not with `direction`'
		]);
		expect(parse({ measure: 'character', choose: 3 }).issues).toEqual([
			'rules.learns.choose: a `character` shows 1 or 2 players'
		]);
		expect(parse({ measure: 'same-alignment', to: ['minion'] }).issues).toEqual([
			'rules.learns.to: only `distance` takes it'
		]);
	});
});
