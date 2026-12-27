/**
 * Token integrity: which reminders stay where they were placed. Each character's
 * classification follows its ability on its wiki page (`wikiUrl(character)`); the
 * behaviour tests cite the pages they encode.
 */
import { describe, expect, it } from 'vitest';
import type { Command } from '#lib/core/engine/commands.ts';
import { newGame, plainGame, run, testCharacters } from '#lib/core/model/fixtures.test-support.ts';
import { undo } from '#lib/core/engine/log.ts';
import { testGameCharacter, testGameData, testGameRules } from '#lib/core/testing/game-data.ts';
import { parseCharacterRules } from '#lib/core/data/character-rules.ts';
import type { Character } from '#lib/core/data/types.ts';
import { Issues } from '#lib/core/data/validate.ts';
import {
	FIXED_REMINDER,
	fixedReminderMove,
	fixedReminderReason,
	isFixedLabel,
	neighbourFollows
} from './reminder-movement.ts';

const data = testGameData();
const movement = [...testGameRules()].flatMap(([id, rules]) =>
	rules.reminderMovement ? [[id, rules.reminderMovement] as const] : []
);
/** Official characters with some tokens that stay put: the labels, and why. */
const FIXED_REMINDERS = Object.fromEntries(
	movement.flatMap(([id, m]) => (m.fixed ? [[id, { labels: m.fixed, why: m.why ?? '' }]] : []))
);
/** Official characters whose tokens all move, and why. */
const MOVING_REMINDERS = Object.fromEntries(
	movement.flatMap(([id, m]) => (!m.fixed && m.why !== undefined ? [[id, m.why]] : []))
);
/** Official characters that can carry a fixed token elsewhere, and how. */
const REMINDER_RELOCATORS = Object.fromEntries(
	movement.flatMap(([id, m]) => (m.relocates ? [[id, m.relocates]] : []))
);

describe('coverage', () => {
	it('classifies every official character with reminder tokens exactly once', () => {
		const fixed = Object.keys(FIXED_REMINDERS);
		const moving = Object.keys(MOVING_REMINDERS);
		expect(fixed.filter((id) => moving.includes(id))).toEqual([]);
		const all = new Set([...fixed, ...moving]);
		const withTokens = data.characters.filter(
			(c) => c.reminders.length + c.remindersGlobal.length > 0
		);
		expect(withTokens.filter((c) => !all.has(c.id)).map((c) => c.id)).toEqual([]);
		expect([...all].filter((id) => !withTokens.some((c) => c.id === id))).toEqual([]);
	});

	it('names only tokens the character really has, each with a reason', () => {
		for (const [id, entry] of Object.entries(FIXED_REMINDERS)) {
			const c = data.byId.get(id)!;
			const tokens = [...c.reminders, ...c.remindersGlobal];
			expect(entry.labels.length, id).toBeGreaterThan(0);
			for (const label of entry.labels) expect(tokens, `${id}: ${label}`).toContain(label);
			expect(entry.why.length, id).toBeGreaterThan(0);
		}
		for (const [id, why] of Object.entries(MOVING_REMINDERS))
			expect(why.length, id).toBeGreaterThan(0);
		for (const id of Object.keys(REMINDER_RELOCATORS)) expect(data.byId.has(id), id).toBe(true);
	});
});

describe('fixedReminderReason', () => {
	const isFixedReminder = (...args: Parameters<typeof fixedReminderReason>) =>
		fixedReminderReason(...args) !== undefined;

	it('keeps start-knowing tokens in place', () => {
		expect(
			isFixedReminder(plainGame(), { characterId: 'barkeep', label: 'Citizen' }, testCharacters)
		).toBe(true);
		expect(
			isFixedReminder(plainGame(), { characterId: 'barkeep', label: 'Wrong' }, testCharacters)
		).toBe(true);
	});

	it('keeps the red herring in place', () => {
		expect(
			isFixedReminder(
				plainGame(),
				{ characterId: 'cardreader', label: 'Red Herring' },
				testCharacters
			)
		).toBe(true);
	});

	it('lets each-night choices move (Apothecary, /Deputy, /Hired Hand)', () => {
		expect(
			isFixedReminder(plainGame(), { characterId: 'apothecary', label: 'Poisoned' }, testCharacters)
		).toBe(false);
		expect(
			isFixedReminder(plainGame(), { characterId: 'deputy', label: 'Safe' }, testCharacters)
		).toBe(false);
		expect(
			isFixedReminder(plainGame(), { characterId: 'hiredhand', label: 'Master' }, testCharacters)
		).toBe(false);
	});

	it('lets the Newspaper Editor’s daily tokens move', () => {
		expect(
			isFixedReminder(
				plainGame(),
				{ characterId: 'newspapereditor', label: 'Henchmen Not Nominated' },
				testCharacters
			)
		).toBe(false);
		expect(
			isFixedReminder(
				plainGame(),
				{ characterId: 'newspapereditor', label: 'Henchman Nominated' },
				testCharacters
			)
		).toBe(false);
	});

	it('lets the Poll Watcher’s daily tokens move', () => {
		expect(
			isFixedReminder(
				plainGame(),
				{ characterId: 'pollwatcher', label: 'Beast Not Voted' },
				testCharacters
			)
		).toBe(false);
		expect(
			isFixedReminder(
				plainGame(),
				{ characterId: 'pollwatcher', label: 'Beast Voted' },
				testCharacters
			)
		).toBe(false);
	});

	it('lets a character’s other tokens move', () => {
		expect(
			isFixedReminder(
				plainGame(),
				{ characterId: 'godparent', label: 'Grandchild' },
				testCharacters
			)
		).toBe(true);
		expect(
			isFixedReminder(plainGame(), { characterId: 'godparent', label: 'Dead' }, testCharacters)
		).toBe(false);
	});

	it('never fixes homebrew tokens without a rule', () => {
		expect(
			isFixedReminder(plainGame(), { characterId: 'my-homebrew', label: 'Know' }, testCharacters)
		).toBe(false);
	});

	// A custom character's own `reminderMovement` works as an official one's: the Fortune
	// Teller's red herring is chosen once.
	it('fixes the tokens a custom character’s rule names', () => {
		const seer: Character = {
			...data.byId.get('cardreader')!,
			id: 'seer',
			reminders: ['Decoy', 'Seen'],
			rules: parseCharacterRules(
				{ reminderMovement: { fixed: ['Decoy'], why: 'Chosen once at setup.' } },
				'seer',
				new Issues(),
				['Decoy', 'Seen']
			)
		};
		const lookup = new Map([['seer', seer]]);
		expect(isFixedReminder(plainGame(), { characterId: 'seer', label: 'Decoy' }, lookup)).toBe(
			true
		);
		expect(isFixedReminder(plainGame(), { characterId: 'seer', label: 'Seen' }, lookup)).toBe(
			false
		);
	});

	it('reports a malformed reminderMovement rule', () => {
		const issues = new Issues();
		parseCharacterRules(
			{ reminderMovement: { fixed: ['Red Herring', 'Nope'], moves: true } },
			'rules',
			issues,
			['Red Herring']
		);
		expect(issues.list.map((i) => i.split(': ')[0])).toEqual([
			'rules.reminderMovement.moves',
			'rules.reminderMovement.fixed'
		]);
		// A custom character gives no reason of its own (M84).
		const missing = new Issues();
		parseCharacterRules({ reminderMovement: { fixed: ['Red Herring'] } }, 'rules', missing, [
			'Red Herring'
		]);
		expect(missing.list).toEqual([]);
	});

	it('gives a plain reason for a custom character’s fixed reminder, which has none of its own (M84)', () => {
		const seer: Character = {
			...data.byId.get('cardreader')!,
			id: 'seer',
			reminders: ['Decoy'],
			rules: parseCharacterRules({ reminderMovement: { fixed: ['Decoy'] } }, 'seer', new Issues(), [
				'Decoy'
			])
		};
		const lookup = new Map([['seer', seer]]);
		expect(fixedReminderReason(plainGame(), { characterId: 'seer', label: 'Decoy' }, lookup)).toBe(
			FIXED_REMINDER
		);
	});
});

describe('isFixedLabel', () => {
	it('reads the same rule from the token’s own character', () => {
		expect(isFixedLabel(testGameCharacter('cardreader'), 'Red Herring')).toBe(true);
		expect(isFixedLabel(testGameCharacter('deputy'), 'Safe')).toBe(false);
		// A custom character has only its own rules, even with an official id (M58).
		expect(isFixedLabel({ id: 'cardreader' }, 'Red Herring')).toBe(false);
	});

	it('reads a custom character’s own rules block', () => {
		const rules = { reminderMovement: { fixed: ['Mark'], why: 'Set once.' } };
		expect(isFixedLabel({ id: 'custom-x', rules }, 'Mark')).toBe(true);
		expect(isFixedLabel({ id: 'custom-x', rules }, 'Other')).toBe(false);
	});
});

describe('fixedReminderMove', () => {
	function placed(characters: string[], reminder: { characterId: string; label: string }) {
		const { session, ctx, seats } = newGame(characters.length);
		const assign = characters.map((characterId, i): Command => ({
			type: 'AssignCharacter',
			seatId: seats[i],
			characterId
		}));
		const s = run(session, ctx, ...assign, { type: 'AddReminder', seatId: seats[1], reminder });
		const reminderId = s.game.seats[seats[1]].reminders[0].reminderId;
		return { s, ctx, seats, reminderId };
	}

	it('warns, but still moves, a fixed token', () => {
		const { s, ctx, seats, reminderId } = placed(
			['cardreader', 'cardcounter', 'outlaw', 'pianoplayer', 'deputy'],
			{
				characterId: 'cardreader',
				label: 'Red Herring'
			}
		);
		expect(fixedReminderMove(s.game, reminderId, seats[3], testCharacters)).toMatchObject({
			reminder: { characterId: 'cardreader', label: 'Red Herring' },
			fromSeatId: seats[1],
			toSeatId: seats[3],
			relocators: []
		});
		const moved = run(s, ctx, { type: 'MoveReminder', reminderId, toSeatId: seats[3] });
		expect(moved.warnings.map((w) => w.code)).toContain('reminder-fixed');
		expect(moved.game.seats[seats[3]].reminders.map((r) => r.reminderId)).toEqual([reminderId]);
	});

	it('does not warn for a moving token or the same seat', () => {
		const { s, ctx, seats, reminderId } = placed(
			['deputy', 'cardcounter', 'outlaw', 'pianoplayer', 'gunfighter'],
			{
				characterId: 'deputy',
				label: 'Safe'
			}
		);
		expect(fixedReminderMove(s.game, reminderId, seats[3], testCharacters)).toBeUndefined();
		expect(fixedReminderMove(s.game, 'missing', seats[3], testCharacters)).toBeUndefined();
		const moved = run(s, ctx, { type: 'MoveReminder', reminderId, toSeatId: seats[3] });
		expect(moved.warnings.map((w) => w.code)).not.toContain('reminder-fixed');
	});

	it('names in-play characters that can legitimately move it', () => {
		const { s, seats, reminderId } = placed(
			['rival', 'cardcounter', 'bonerancher', 'dentist', 'deputy'],
			{
				characterId: 'rival',
				label: 'Twin'
			}
		);
		expect(fixedReminderMove(s.game, reminderId, seats[1], testCharacters)).toBeUndefined();
		expect(fixedReminderMove(s.game, reminderId, seats[4], testCharacters)?.relocators).toEqual([
			{ characterId: 'dentist', does: REMINDER_RELOCATORS.dentist }
		]);
	});
});

describe('tokens after players change seats', () => {
	/** Seats `characters` in order, then puts `label` of `owner` on each of `on`. */
	function seated(characters: string[], owner: string, label: string, on: number[]) {
		const { session, ctx, seats } = newGame(characters.length);
		const commands: Command[] = [
			...characters.map((characterId, i): Command => ({
				type: 'AssignCharacter',
				seatId: seats[i],
				characterId
			})),
			...on.map((i): Command => ({
				type: 'AddReminder',
				seatId: seats[i],
				reminder: { characterId: owner, label }
			}))
		];
		return { s: run(session, ctx, ...commands), ctx, seats };
	}
	const holders = (
		game: { seating: string[]; seats: Record<string, { reminders: { label: string }[] }> },
		label: string
	) => game.seating.filter((id) => game.seats[id].reminders.some((r) => r.label === label));

	it('keeps a token on its player, wherever they move', () => {
		// The Seating Hostess: swapped players take their reminders with them. The Rattlesnake's choice is a
		// player, not a place.
		const { s, ctx, seats } = seated(
			['rattlesnake', 'cardcounter', 'railroadtycoon', 'pianoplayer', 'deputy'],
			'rattlesnake',
			'Poisoned',
			[1]
		);
		const moved = run(s, ctx, { type: 'SwapSeats', seatA: seats[1], seatB: seats[3] });
		expect(holders(moved.game, 'Poisoned')).toEqual([seats[1]]);
		const again = run(moved, ctx, { type: 'MoveSeat', seatId: seats[1], position: 4 });
		expect(holders(again.game, 'Poisoned')).toEqual([seats[1]]);
		expect(again.warnings.map((w) => w.code)).not.toContain('reminder-followed');
	});

	it("moves the Schoolteacher's Cannot Die to her new neighbour", () => {
		const { s, ctx, seats } = seated(
			['schoolteacher', 'cardcounter', 'outlaw', 'pianoplayer', 'deputy', 'gunfighter'],
			'schoolteacher',
			'Cannot Die',
			[1, 5]
		);
		// The Piano Player swaps with the Card Counter, so now sits beside the Schoolteacher.
		const swapped = run(s, ctx, { type: 'SwapSeats', seatA: seats[1], seatB: seats[3] });
		expect(new Set(holders(swapped.game, 'Cannot Die'))).toEqual(new Set([seats[3], seats[5]]));
		expect(swapped.warnings.find((w) => w.code === 'reminder-followed')?.message).toBe(
			'Schoolteacher’s Cannot Die moved from Seat 2 to Seat 4, the new neighbour.'
		);
		// One undo puts the players and the token back.
		expect(holders(undo(swapped).game, 'Cannot Die')).toEqual([seats[1], seats[5]]);
	});

	it('moves both when the Schoolteacher herself moves, and leaves a token placed elsewhere', () => {
		const { s, ctx, seats } = seated(
			['schoolteacher', 'cardcounter', 'outlaw', 'pianoplayer', 'deputy', 'gunfighter'],
			'schoolteacher',
			'Cannot Die',
			[1, 5, 2]
		);
		const before = s.game;
		const after = {
			...before,
			seating: [seats[3], seats[1], seats[2], seats[0], seats[4], seats[5]]
		};
		const follows = neighbourFollows(before, after, ctx.characters);
		// Her new neighbours are the Outlaw (who already has one, placed by hand) and the Deputy.
		expect(follows.map((f) => [f.fromSeatId, f.toSeatId])).toEqual([[seats[1], seats[4]]]);
	});

	it("moves the Plague Rider's Poisoned to its nearest Townsfolk", () => {
		const { s, ctx, seats } = seated(
			['plaguerider', 'cardcounter', 'railroadtycoon', 'pianoplayer', 'deputy', 'folkhero'],
			'plaguerider',
			'Poisoned',
			[1, 4]
		);
		// The Card Counter moves away: the Piano Player is now the nearest Townsfolk clockwise; the Deputy stays
		// the nearest anticlockwise past the Folk Hero.
		const moved = run(s, ctx, { type: 'MoveSeat', seatId: seats[1], position: 3 });
		expect(new Set(holders(moved.game, 'Poisoned'))).toEqual(new Set([seats[3], seats[4]]));
	});

	it("leaves the Bone Rancher's poisoned neighbour alone", () => {
		// The poisoned Townsfolk is chosen once, when the Minion dies.
		const { s, ctx, seats } = seated(
			['bonerancher', 'cardcounter', 'railroadtycoon', 'pianoplayer', 'deputy'],
			'bonerancher',
			'Poisoned',
			[3]
		);
		const moved = run(s, ctx, { type: 'MoveSeat', seatId: seats[3], position: 0 });
		expect(holders(moved.game, 'Poisoned')).toEqual([seats[3]]);
	});

	it('only follows tokens that mark neighbours', () => {
		for (const [id, rules] of testGameRules()) {
			for (const label of rules.reminderMovement?.followsNeighbours ?? [])
				expect(rules.reminderTargets?.[label]?.neighbour?.of, `${id}: ${label}`).toBe('self');
		}
	});
});
