import { describe, expect, it } from 'vitest';
import { parseGameMode, parseSpecialRule } from './validate.ts';
import { specialRuleById } from '#lib/core/testing/special-rules/index.ts';
import { choicesOf, defaultsOf, switched, withDefaults } from './switches.ts';
import type { SpecialRule } from './types.ts';

// Each switch's words, as Trevor approved them (features/modes/approved-about.ts).
const PLUS_ONE_NAMED = 'Tell the table which character from off the script is in play.';
const INFINITE_NAMED = 'Tell the table which characters from off the script are in play.';
const PLUS_ONE_MAY_BE = 'Tell the table that one character from off the script may be in play.';
const DJINN_THREE_ALIVE = 'While only 3 players are alive, no one may choose to die this way.';
const DUPLICATE_DEMONS = 'You may put more than one copy of a character in the bag.';
const SEAT_7_WHISPER =
	'One seat is dealt a character as usual, but no one plays it. Make its choices arbitrarily. You may speak for it twice: once privately and once publicly.';
const SEAT_7_RISE_UP =
	'Once per day, while the seat still has a vote, you may add its vote to one nomination, before the next nomination is made. Announce it before the players vote.';
const SEAT_7_AT_HOME =
	'If a new player sits in the seat during the game, you may let them stay and speak for it. Don’t tell them its character or anything it learned.';
const SEAT_7_PROTECTOR =
	'Wake one player and tell them they have been chosen to protect the seat no one plays. If that seat is executed, you may have them die too.';

/** The rule as its file has it, with no switches left to flip, as a game keeps it. */
function plain(rule: SpecialRule): SpecialRule {
	const copy = { ...rule };
	delete copy.switches;
	return copy;
}

describe('rule switches', () => {
	const plusOne = specialRuleById('plus-one')!;
	const infinite = specialRuleById('infinite-possibilities')!;

	it('leave a rule as its file has it until a switch is changed', () => {
		expect(switched(plusOne, {})).toEqual(plain(plusOne));
		expect(switched(infinite, { 'infinite-possibilities:named': false })).toEqual(plain(infinite));
	});

	it('name the extra characters on +1 and Infinite Possibilities, with no range offered', () => {
		const named = switched(plusOne, { 'plus-one:named': true });
		expect(named.setup.information?.[0]?.instructions).toBe(PLUS_ONE_NAMED);
		const many = switched(infinite, { 'infinite-possibilities:named': true });
		expect(many.setup.information).toEqual([{ instructions: INFINITE_NAMED }]);
		expect(many.setup.pool).toMatchObject({ announceRange: false, count: { min: 1, max: 4 } });
		// The copy a game keeps is still a valid rule file.
		expect(parseSpecialRule(many).ok).toBe(true);
	});

	// Trevor (2026-10-22): +1 and Infinite Possibilities "alwasy have those added to the bag",
	// and a game where they may or may not be in play "would be beneficial to be built".
	it('let +1 and Infinite Possibilities deal none, with +1 telling the table one may be', () => {
		const none = switched(plusOne, { 'plus-one:may-be-none': true });
		expect(none.setup.pool).toMatchObject({ count: { min: 0, max: 1 } });
		expect(none.setup.information?.[0]?.instructions).toBe(PLUS_ONE_MAY_BE);
		expect(parseSpecialRule(none).ok).toBe(true);
		// Named, the Storyteller names it, or says none is.
		const named = switched(plusOne, { 'plus-one:named': true, 'plus-one:may-be-none': true });
		expect(named.setup.information?.[0]?.instructions).toBe(PLUS_ONE_NAMED);
		expect(named.setup.pool).toMatchObject({ count: { min: 0, max: 1 } });
		const many = switched(infinite, { 'infinite-possibilities:may-be-none': true });
		expect(many.setup.pool).toMatchObject({ announceRange: true, count: { min: 0, max: 4 } });
		expect(many.setup.information).toBeUndefined();
		expect(choicesOf([none, many], (id) => specialRuleById(id))).toEqual({
			'plus-one:may-be-none': true,
			'infinite-possibilities:may-be-none': true
		});
	});

	// https://beardytas.com/garden-of-djinn/the-djinns-bargain/: the page's 3-player limit,
	// which the rule text leaves out (Trevor, 2026-10-23: a setting).
	it("add the Djinn's Bargain's 3-player limit to its instructions", () => {
		const bargain = specialRuleById('djinns-bargain')!;
		expect(switched(bargain, {})).toEqual(plain(bargain));
		const limited = switched(bargain, { 'djinns-bargain:three-alive': true });
		expect(limited.setup.ruleChanges?.[0]?.instructions).toBe(
			`${bargain.setup.ruleChanges?.[0]?.instructions} ${DJINN_THREE_ALIVE}`
		);
		expect(limited.rules?.onNominated).toEqual({ effect: 'nominator-may-die', minAlive: 4 });
		expect(parseSpecialRule(limited).ok).toBe(true);
	});

	// https://beardytas.com/garden-of-djinn/the-ballad-of-seat-7/, A Terrifying Whisper: "The Seat
	// may speak twice per game. Once privately and once publicly."
	it('let Seat 7 speak once privately and once publicly under A Terrifying Whisper', () => {
		const rule = specialRuleById('seat-7')!;
		expect(switched(rule, {})).toEqual(plain(rule));
		const whisper = switched(rule, { 'seat-7:terrifying-whisper': true });
		expect(whisper.setup.seats).toMatchObject({
			speaks: 'private-and-public',
			instructions: SEAT_7_WHISPER
		});
		expect(parseSpecialRule(whisper).ok).toBe(true);
	});

	// https://beardytas.com/garden-of-djinn/the-ballad-of-seat-7/, Seats Rise Up: "Once per day,
	// if the seat still has a vote, the storyteller may choose one nomination and a vote to it's
	// total." Amnesiac at Home: "If a new player sits in seat 7 during the game the storyteller
	// can choose to let them stay and speak for the seat."
	it('add Seats Rise Up and Amnesiac at Home to Seat 7 as instructions of their own', () => {
		const rule = specialRuleById('seat-7')!;
		const both = switched(rule, { 'seat-7:seats-rise-up': true, 'seat-7:amnesiac-at-home': true });
		expect(both.setup.seats).toMatchObject({ votes: 'once-per-day' });
		expect(both.setup.ruleChanges).toEqual([
			{ instructions: SEAT_7_RISE_UP },
			{ instructions: SEAT_7_AT_HOME }
		]);
		expect(parseSpecialRule(both).ok).toBe(true);
		expect(choicesOf([both], (id) => specialRuleById(id))).toEqual({
			'seat-7:seats-rise-up': true,
			'seat-7:amnesiac-at-home': true
		});
	});

	// https://beardytas.com/garden-of-djinn/the-ballad-of-seat-7/, The Grandmother Principle: "At
	// the start of night 1, one player is woken to learn that they have been chose to protect the
	// seat."
	it('wake a protector on the first night under The Grandmother Principle', () => {
		const rule = specialRuleById('seat-7')!;
		const protector = switched(rule, { 'seat-7:grandmother-principle': true });
		expect(protector.rules?.nightWakes).toEqual([
			{ when: 'one-night', night: 1, chosen: true, text: SEAT_7_PROTECTOR }
		]);
		expect(protector.setup.ruleChanges).toEqual([{ instructions: SEAT_7_PROTECTOR }]);
		expect(parseSpecialRule(protector).ok).toBe(true);
	});

	// Trevor (2026-10-24): "allow duplicate demons could be a setting".
	it('let Demons repeat too under Duplicate Characters', () => {
		const rule = specialRuleById('duplicate-characters')!;
		expect(switched(rule, {})).toEqual(plain(rule));
		const demons = switched(rule, { 'duplicate-characters:demons': true });
		expect(demons.setup.duplicates).toMatchObject({
			kind: 'allowed',
			notTypes: [],
			instructions: DUPLICATE_DEMONS
		});
		expect(parseSpecialRule(demons).ok).toBe(true);
	});

	it('read back from the kept rules, so Character selection shows them as set', () => {
		const find = (id: string) => specialRuleById(id);
		const named = switched(plusOne, { 'plus-one:named': true });
		expect(choicesOf([named, infinite], find)).toEqual({ 'plus-one:named': true });
		expect(choicesOf([plusOne], find)).toEqual({});
	});

	it('stand as chosen in the copy a script carries, and can still be flipped', () => {
		const carried = withDefaults(plusOne, { 'plus-one:named': true });
		expect(parseSpecialRule(carried).ok).toBe(true);
		expect(defaultsOf([carried])).toEqual({
			'plus-one:named': true,
			'plus-one:may-be-none': false
		});
		expect(switched(carried, {})).toEqual(switched(plusOne, { 'plus-one:named': true }));
		expect(switched(carried, { 'plus-one:named': false })).toEqual(plain(plusOne));
	});
});

describe('a rule file’s switches', () => {
	const base = plain(specialRuleById('seat-7')!);
	const issues = (switches: unknown) => {
		const read = parseSpecialRule({ ...base, switches });
		return read.ok ? [] : read.issues;
	};

	it('must each have an id, a name and a change of the setup or rules', () => {
		expect(
			issues([
				{ id: 'one', name: 'One', set: { setup: { seats: { speaks: 'private-and-public' } } } }
			])
		).toEqual([]);
		expect(issues('one')).toEqual([expect.stringContaining('switches: must be a list')]);
		expect(issues([{ id: 'One', name: ' ', code: 'x', set: { name: {} } }])).toEqual([
			'switches[0].code: unknown field',
			expect.stringContaining('switches[0].id'),
			'switches[0].name: must be a name',
			expect.stringContaining('switches[0].set.name')
		]);
		expect(issues([{ id: 'one', name: 'One' }])).toEqual([
			'switches[0]: must set or add something'
		]);
	});

	it('are refused when any mix of them no longer reads as a rule', () => {
		const spoken = {
			id: 'spoken',
			name: 'Spoken',
			set: { setup: { seats: { speaks: 'shouting' } } }
		};
		expect(issues([spoken])).toEqual([expect.stringContaining('with Spoken on, setup.seats')]);
		const whole = { id: 'towns', name: 'Towns', set: { setup: { towns: { count: 2 } } } };
		expect(issues([whole])[0]).toContain('with Towns on, setup.towns');
	});

	it('are a special rule’s alone', () => {
		const mode = { ...base, kind: 'game-mode', switches: [] };
		expect(parseGameMode(mode)).toMatchObject({ ok: false });
	});
});
