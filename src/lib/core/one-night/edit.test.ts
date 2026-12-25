import { nightRules } from '#lib/core/testing/games/game-files.test-support.ts';
import { describe, expect, it } from 'vitest';
import { rowAt } from '#lib/core/data/ruleset/deal-counts.ts';
import { readNightParts, type NightParts } from '#lib/core/data/ruleset/read-night.ts';
import { Issues } from '#lib/core/data/validate.ts';
import {
	canMove,
	centreSeen,
	conditionFor,
	conditionOf,
	CONDITIONS,
	draftParts,
	handFor,
	lookKind,
	LOOKS,
	teamUsed,
	withAlone,
	withCentre,
	withCentreSeen,
	withCopies,
	withFirst,
	withJoining,
	withLook,
	withMost,
	withMoved,
	withoutRole,
	withOwnCard,
	withPlayers,
	withSees,
	withSwap,
	withSwapSetting,
	withTaker,
	withTwoDice,
	withWaking,
	withWays,
	type ConditionKind
} from './edit.ts';

const cards = draftParts(nightRules('before-sunup'));
const dice = draftParts(nightRules('pie-thief'));

function problems(game: NightParts): readonly string[] {
	const issues = new Issues();
	readNightParts(game, '', issues);
	return issues.list;
}

const night = (game: NightParts) => game.night.cards!;
const order = (game: NightParts) => night(game).wakes.map((wake) => wake.role);
const wakeOf = (game: NightParts, role: string) =>
	night(game).wakes.find((wake) => wake.role === role)!;
const roleOf = (game: NightParts, id: string) => game.types.find((role) => role.id === id)!;
const teamOf = (game: NightParts, id: string) => game.alignments.find((team) => team.id === id)!;
const dealt = (game: NightParts, players: number) => rowAt(game.setup, players);

describe('a draft', () => {
	it('reads a game whole', () => {
		expect(problems(cards)).toEqual([]);
		expect(problems(dice)).toEqual([]);
		expect(draftParts(cards)).toEqual(cards);
		expect(draftParts(dice)).toEqual(dice);
	});

	it('reads as blanks where nothing is written', () => {
		const blank = draftParts(undefined);
		expect(blank.types).toEqual([]);
		expect(blank.setup.min).toBe(0);
	});
});

describe('a role taken out', () => {
	it('wakes no more, is seen by no one and wins for no one', () => {
		const game = withoutRole(cards, 'outlaw');
		expect(order(game)).not.toContain('outlaw');
		expect(wakeOf(game, 'accomplice')).toEqual({ role: 'accomplice' });
		expect(night(game).first).not.toHaveProperty('outlaw');
		// What needs a Outlaw dead or in play can't happen; "none in play" always does.
		expect(teamOf(game, 'town').wins).toEqual([[{ deaths: 'none' }]]);
		expect(teamOf(game, 'outlaw')).not.toHaveProperty('wins');
		expect(roleOf(game, 'accomplice').alsoWins).toEqual([[{ own: 'lives' }, { deaths: 'some' }]]);
	});

	it('leaves its seats to another role, never the one that takes', () => {
		const game = withoutRole(dice, 'farmhand');
		expect(dealt(game, 5)).toEqual({ thief: 1, patsy: 4 });
		expect(roleOf(game, 'patsy').optional).toBeUndefined();
		expect(problems(game)).toEqual([]);
	});

	it('leaves its team unused', () => {
		expect(teamUsed(cards, 'glory-hound')).toBe(true);
		expect(teamUsed(withoutRole(cards, 'glory-hound'), 'glory-hound')).toBe(false);
	});
});

describe('dealing', () => {
	it('keeps the first cards within how many there may be', () => {
		const game = withMost(cards, 'outlaw', 1);
		expect(roleOf(game, 'outlaw').most).toBeUndefined();
		expect(night(game).first?.outlaw).toBe(1);
		expect(roleOf(withMost(cards, 'tracker', 3), 'tracker').most).toBe(3);
	});

	it('changes which cards setup starts with', () => {
		expect(night(withFirst(cards, 'barfly', 1)).first?.barfly).toBe(1);
		expect(night(withFirst(cards, 'tracker', 0)).first).not.toHaveProperty('tracker');
	});

	it('deals a new count like the nearest one', () => {
		const game = withPlayers(dice, 3, 9);
		expect(problems(game)).toEqual([]);
		expect(dealt(game, 3)).toEqual({ thief: 1, farmhand: 2 });
		expect(dealt(game, 9)).toEqual({ thief: 1, farmhand: 8 });
		expect(game.night.dice?.two).toEqual([3, 4]);
		expect(game.night.dice?.followers?.at['9']).toEqual(dice.night.dice?.followers?.at['8']);
	});

	it('forgets the counts it no longer plays', () => {
		const game = withPlayers(dice, 5, 6);
		expect([4, 5, 6, 7].filter((n) => dealt(game, n))).toEqual([5, 6]);
		expect(game.night.dice).not.toHaveProperty('two');
		expect(Object.keys(game.night.dice?.followers?.at ?? {})).toEqual(['5', '6']);
		expect(problems(game)).toEqual([]);
	});

	it('has a hand for any table: the first cards, then more of the roles in order', () => {
		expect(handFor(cards, 3)).toEqual(night(cards).first);
		const total = (hand: Record<string, number>) =>
			Object.values(hand).reduce((sum, n) => sum + n, 0);
		expect(total(handFor(cards, 10))).toBe(13);
		expect(total(handFor(withPlayers(cards, 3, 3), 2))).toBe(5);
	});

	it('plays cards at any count it has the cards for', () => {
		expect(withPlayers(cards, 4, 8).setup).toEqual({ min: 4, max: 8 });
	});
});

describe('the order they wake in', () => {
	it('moves a role earlier or later', () => {
		const at = order(cards).indexOf('tracker');
		const game = withMoved(cards, at, 1);
		expect(order(game).slice(at, at + 2)).toEqual(['pickpocket', 'tracker']);
		expect(order(withMoved(game, at + 1, -1))).toEqual(order(cards));
	});

	it('keeps a role that copies first', () => {
		expect(canMove(night(cards), 0, 1)).toBe(false);
		expect(canMove(night(cards), 1, -1)).toBe(false);
		expect(canMove(night(cards), order(cards).length - 1, 1)).toBe(false);
		expect(withMoved(cards, 1, -1)).toEqual(cards);
	});

	it('wakes a role last, or lets it sleep', () => {
		expect(order(withWaking(cards, 'quick-draw', true)).at(-1)).toBe('quick-draw');
		expect(order(withWaking(cards, 'tracker', false))).not.toContain('tracker');
	});
});

describe('what a role does', () => {
	it('looks at each kind of card', () => {
		for (const kind of LOOKS) {
			const game = withLook(cards, 'outlaw', kind);
			expect(lookKind(wakeOf(game, 'outlaw'))).toBe(kind);
			expect(problems(game)).toEqual([]);
		}
	});

	it('looks at no more centre cards than there are', () => {
		const game = withCentre(withCentreSeen(cards, 'tracker', 3), 1);
		expect(centreSeen(wakeOf(game, 'tracker'))).toBe(1);
		expect(problems(game)).toEqual([]);
	});

	it('looks alone only while it wakes with others and looks at nothing else', () => {
		expect(wakeOf(withAlone(cards, 'old-partner', true), 'old-partner').alone).toBe(1);
		expect(wakeOf(withSees(cards, 'outlaw', []), 'outlaw')).toEqual({ role: 'outlaw' });
		expect(wakeOf(withLook(cards, 'outlaw', 'player'), 'outlaw').alone).toBeUndefined();
		expect(centreSeen(wakeOf(withCentreSeen(cards, 'outlaw', 2), 'outlaw'))).toBe(2);
	});

	it('sees the card it took only when it takes one', () => {
		const game = withSwap(cards, 'pickpocket', 'two-others');
		expect(wakeOf(game, 'pickpocket').swap).toEqual({ with: 'two-others', optional: true });
		expect(wakeOf(withSwapSetting(cards, 'barfly', 'sees', true), 'barfly').swap?.sees).toBe(true);
		expect(wakeOf(withSwap(cards, 'pickpocket', undefined), 'pickpocket')).toEqual({
			role: 'pickpocket'
		});
	});

	it('copies first of all, as one card, and does nothing else', () => {
		const one = withCopies(cards, 'copycat', false);
		const game = withCopies(one, 'old-partner', true);
		expect(wakeOf(game, 'old-partner')).toEqual({ role: 'old-partner', copies: true });
		expect(order(game)[0]).toBe('old-partner');
		expect(roleOf(game, 'old-partner').most).toBeUndefined();
	});

	it('sees its own card', () => {
		expect(wakeOf(withOwnCard(cards, 'tracker', true), 'tracker').ownCard).toBe(true);
		expect(wakeOf(withOwnCard(cards, 'night-owl', false), 'night-owl').ownCard).toBeUndefined();
	});
});

describe('a night of dice', () => {
	it('gives the taker’s one seat to another role', () => {
		const game = withTaker(dice, 'patsy');
		expect(dealt(game, 6)).toEqual({ patsy: 1, farmhand: 5 });
		expect(roleOf(game, 'patsy').optional).toBeUndefined();
		expect(problems(game)).toEqual([]);
		const swapped = withTaker(dice, 'farmhand');
		expect(dealt(swapped, 6)).toEqual({ farmhand: 1, thief: 5 });
		expect(problems(swapped)).toEqual([]);
	});

	it('rolls two dice where asked', () => {
		expect(withTwoDice(dice, 5, true).night.dice?.two).toEqual([4, 5]);
		expect(withTwoDice(dice, 4, false).night.dice).not.toHaveProperty('two');
	});

	it('has no one join when every table says none', () => {
		const words = { one: 'Helper', many: 'Helpers' };
		let game = dice;
		for (let n = 4; n <= 8; n++) game = withJoining(game, n, { count: 0 }, words);
		expect(game.night.dice).not.toHaveProperty('followers');
		const again = withJoining(game, 5, { count: 1 }, words);
		expect(again.night.dice?.followers).toEqual({ ...words, at: { 5: { count: 1 } } });
		expect(problems(again)).toEqual([]);
	});
});

describe('ways to win', () => {
	it('reads back every condition it writes', () => {
		for (const [kind, asksRole] of Object.entries(CONDITIONS) as [ConditionKind, boolean][]) {
			expect(conditionOf(conditionFor(kind, 'tracker'))).toEqual(
				asksRole ? { kind, role: 'tracker' } : { kind }
			);
		}
	});

	it('gives a team its first way, with a line to read out', () => {
		const team = { of: 'team', id: 'glory-hound' } as const;
		const game = withWays(cards, team, [[{ deaths: 'none' }]], 'Glory Hound wins.');
		expect(teamOf(game, 'glory-hound')).toMatchObject({
			wins: [[{ deaths: 'none' }]],
			winLine: 'Glory Hound wins.'
		});
		expect(problems(game)).toEqual([]);
		expect(teamOf(withWays(game, team, [[]]), 'glory-hound')).not.toHaveProperty('wins');
	});

	it('gives a role a way of its own', () => {
		const role = { of: 'role', id: 'quick-draw' } as const;
		const game = withWays(cards, role, [[{ own: 'lives' }]]);
		expect(roleOf(game, 'quick-draw').alsoWins).toEqual([[{ own: 'lives' }]]);
		expect(roleOf(withWays(game, role, []), 'quick-draw')).not.toHaveProperty('alsoWins');
	});
});
