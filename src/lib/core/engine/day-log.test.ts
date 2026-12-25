/**
 * The day log: nominations, executions, ability uses, notes and night info, cleared by hand
 * with "New day". Rules sources:
 * - Glossary ("Nomination", "Execution")
 * - Gunfighter and /Newlywed ("No Ability" once used)
 * - Exile (Travellers are exiled; exile is not an
 *   execution)
 */
import { describe, expect, it } from 'vitest';
import { newGame, refused, run, warned } from '#lib/core/model/fixtures.test-support.ts';
import type { Command } from './commands.ts';
import { undo, type GameSession } from './log.ts';
import { dayAhead } from './dawns.ts';

const names = ['Ana', 'Ben', 'Cat', 'Dev', 'Eve'];

function setup() {
	const { session, ctx, seats } = newGame(names);
	const s = run(
		session,
		ctx,
		{ type: 'AssignCharacter', seatId: seats[0], characterId: 'outlaw' },
		{ type: 'AssignCharacter', seatId: seats[1], characterId: 'gunfighter' },
		{ type: 'AssignCharacter', seatId: seats[2], characterId: 'newlywed' },
		{ type: 'AssignCharacter', seatId: seats[3], characterId: 'apothecary' },
		{ type: 'AssignCharacter', seatId: seats[4], characterId: 'barkeep' }
	);
	return { session: s, ctx, seats };
}

describe('a new game', () => {
	it('starts with an empty day log and no past days', () => {
		const { session } = setup();
		expect(session.game.today).toEqual({ entries: [] });
		expect(session.game.pastDays).toEqual([]);
	});
});

describe('Nominate', () => {
	it('logs who nominated whom, in order', () => {
		const { session, ctx, seats } = setup();
		const s = run(
			session,
			ctx,
			{ type: 'Nominate', nominator: seats[3], nominee: seats[1] },
			{ type: 'Nominate', nominator: seats[1], nominee: seats[3] }
		);
		expect(s.game.today.entries).toEqual([
			{ kind: 'nomination', entryId: expect.any(String), nominator: seats[3], nominee: seats[1] },
			{ kind: 'nomination', entryId: expect.any(String), nominator: seats[1], nominee: seats[3] }
		]);
	});

	it('warns, but allows, a second nomination by or of the same player', () => {
		const { session, ctx, seats } = setup();
		const s = run(session, ctx, { type: 'Nominate', nominator: seats[0], nominee: seats[1] });
		expect(warned(s, ctx, { type: 'Nominate', nominator: seats[0], nominee: seats[2] })).toEqual([
			'already-nominated'
		]);
		expect(warned(s, ctx, { type: 'Nominate', nominator: seats[2], nominee: seats[1] })).toEqual([
			'already-nominee'
		]);
	});

	it('warns when a dead player nominates', () => {
		const { session, ctx, seats } = setup();
		const s = run(session, ctx, { type: 'SetDead', seatId: seats[2], dead: true });
		expect(warned(s, ctx, { type: 'Nominate', nominator: seats[2], nominee: seats[0] })).toEqual([
			'dead-nominator'
		]);
	});

	it('refuses an unknown seat', () => {
		const { session, ctx, seats } = setup();
		expect(
			refused(session, ctx, { type: 'Nominate', nominator: 'nobody', nominee: seats[0] })
		).toBe('unknown-seat');
	});

	it('can be edited and removed by the Storyteller', () => {
		const { session, ctx, seats } = setup();
		let s = run(session, ctx, { type: 'Nominate', nominator: seats[0], nominee: seats[1] });
		const entryId = s.game.today.entries[0].entryId;
		s = run(s, ctx, { type: 'EditNomination', entryId, nominator: seats[3], nominee: seats[1] });
		expect(s.game.today.entries[0]).toMatchObject({ nominator: seats[3], nominee: seats[1] });
		s = run(s, ctx, { type: 'RemoveDayEntry', entryId });
		expect(s.game.today.entries).toEqual([]);
	});

	// Defence Counsel: the nominee chooses a player to speak.
	it('records whom the nominee chose, kept while the nominee stays the same', () => {
		const { session, ctx, seats } = setup();
		let s = run(session, ctx, { type: 'Nominate', nominator: seats[0], nominee: seats[1] });
		const entryId = s.game.today.entries[0].entryId;
		s = run(s, ctx, { type: 'ChooseForNomination', entryId, chosen: seats[2] });
		expect(s.game.today.entries[0]).toMatchObject({ chosen: seats[2] });
		expect(warned(s, ctx, { type: 'ChooseForNomination', entryId, chosen: seats[2] })).toEqual([
			'no-change'
		]);
		const nominator = run(s, ctx, {
			type: 'EditNomination',
			entryId,
			nominator: seats[3],
			nominee: seats[1]
		});
		expect(nominator.game.today.entries[0]).toMatchObject({ chosen: seats[2] });
		const nominee = run(s, ctx, {
			type: 'EditNomination',
			entryId,
			nominator: seats[0],
			nominee: seats[3]
		});
		expect('chosen' in nominee.game.today.entries[0]).toBe(false);
		const cleared = run(s, ctx, { type: 'ChooseForNomination', entryId });
		expect('chosen' in cleared.game.today.entries[0]).toBe(false);
	});
});

describe('SetDayMark', () => {
	it('marks and clears whether the Demon voted, with undo', () => {
		const { session, ctx } = setup();
		const s = run(session, ctx, { type: 'SetDayMark', mark: 'demon-voted', value: true });
		expect(s.game.today.marks?.['demon-voted']).toBe(true);
		const cleared = run(s, ctx, { type: 'SetDayMark', mark: 'demon-voted' });
		expect('marks' in cleared.game.today).toBe(false);
		expect(undo(s).game.today.marks?.['demon-voted']).toBeUndefined();
	});

	// Poll Watcher (How to Run: swap the two tokens)
	it('swaps the Poll Watcher’s Demon Not Voted and Demon Voted tokens with the mark', () => {
		const { session, ctx, seats } = setup();
		const s = run(session, ctx, {
			type: 'AssignCharacter',
			seatId: seats[4],
			characterId: 'pollwatcher'
		});
		const labels = (g: GameSession) => g.game.seats[seats[4]].reminders.map((r) => r.label);
		const no = run(s, ctx, { type: 'SetDayMark', mark: 'demon-voted', value: false });
		expect(labels(no)).toEqual(['Beast Not Voted']);
		const yes = run(no, ctx, { type: 'SetDayMark', mark: 'demon-voted', value: true });
		expect(labels(yes)).toEqual(['Beast Voted']);
		expect(labels(run(yes, ctx, { type: 'SetDayMark', mark: 'demon-voted' }))).toEqual([]);
		expect(labels(undo(yes))).toEqual(['Beast Not Voted']);
	});

	// Newspaper Editor (How to Run: swap the two tokens)
	it('marks whether a Minion nominated with the Newspaper Editor’s tokens', () => {
		const { session, ctx, seats } = setup();
		const s = run(
			session,
			ctx,
			{ type: 'AssignCharacter', seatId: seats[4], characterId: 'newspapereditor' },
			{ type: 'SetDayMark', mark: 'minion-nominated', value: true }
		);
		expect(s.game.today.marks).toEqual({ 'minion-nominated': true });
		expect(s.game.seats[seats[4]].reminders.map((r) => r.label)).toEqual(['Henchman Nominated']);
	});

	// Newspaper Editor: a Minion's nomination is a yes.
	it('marks a Minion nominated when a Minion’s nomination is recorded', () => {
		const { session, ctx, seats } = setup();
		const s = run(session, ctx, {
			type: 'AssignCharacter',
			seatId: seats[4],
			characterId: 'newspapereditor'
		});
		// The Gunfighter's nomination changes nothing; the Apothecary's marks it, tokens and all.
		const good = run(s, ctx, { type: 'Nominate', nominator: seats[1], nominee: seats[2] });
		expect(good.game.today.marks).toBeUndefined();
		const minion = run(good, ctx, { type: 'Nominate', nominator: seats[3], nominee: seats[0] });
		expect(minion.game.today.marks).toEqual({ 'minion-nominated': true });
		expect(minion.game.seats[seats[4]].reminders.map((r) => r.label)).toEqual([
			'Henchman Nominated'
		]);
		// One undo takes back the nomination and its mark together.
		expect(undo(minion).game.today.marks).toBeUndefined();
	});

	it('leaves the mark alone without a Newspaper Editor in play', () => {
		const { session, ctx, seats } = setup();
		const s = run(session, ctx, { type: 'Nominate', nominator: seats[3], nominee: seats[0] });
		expect(s.game.today.marks).toBeUndefined();
	});

	it('refuses a mark it does not know', () => {
		const { session, ctx } = setup();
		expect(
			refused(session, ctx, { type: 'SetDayMark', mark: 'bad' as 'demon-voted', value: true })
		).toBe('invalid-day-mark');
	});

	it('changes nothing when the mark is the same', () => {
		const { session, ctx } = setup();
		expect(warned(session, ctx, { type: 'SetDayMark', mark: 'demon-voted' })).toEqual([
			'no-change'
		]);
	});
});

// Whispering Canyon (the Storyteller picks the phrase)
describe('SetPrepValue', () => {
	it('stores, replaces and clears a value chosen during prep, with undo', () => {
		const { session, ctx } = setup();
		const key = 'whisperingcanyon.phrase';
		const s = run(session, ctx, { type: 'SetPrepValue', key, value: '  I am the walrus ' });
		expect(s.game.prepValues).toEqual({ [key]: 'I am the walrus' });
		expect(warned(s, ctx, { type: 'SetPrepValue', key, value: 'I am the walrus' })).toEqual([
			'no-change'
		]);
		const cleared = run(s, ctx, { type: 'SetPrepValue', key, value: '' });
		expect(cleared.game.prepValues).toEqual({});
		expect(undo(s).game.prepValues).toBeUndefined();
	});

	it('refuses a value with no key', () => {
		const { session, ctx } = setup();
		expect(refused(session, ctx, { type: 'SetPrepValue', key: ' ', value: 'x' })).toBe(
			'invalid-prep-value'
		);
	});
});

describe('Execute', () => {
	it('logs the execution and kills the player by execution', () => {
		const { session, ctx, seats } = setup();
		const s = run(session, ctx, { type: 'Execute', seatId: seats[3] });
		expect(s.game.seats[seats[3]]).toMatchObject({ dead: true, deathCause: 'execution' });
		expect(s.game.today.entries).toEqual([
			{
				kind: 'execution',
				entryId: expect.any(String),
				seatId: seats[3],
				died: true,
				// Who was alive just before it, for a rule checked at that moment (M44).
				alive: session.game.seating
			}
		]);
		// One command, so one undo brings the player back and empties the log.
		const back = undo(s);
		expect(back.game.seats[seats[3]].dead).toBe(false);
		expect(back.game.today.entries).toEqual([]);
	});

	// Newlywed: the Townsfolk who nominates it is executed,
	// so the Newlywed is the cause (Trevor, 2026-10-27).
	it('records the character whose ability executed the player as the cause', () => {
		const { session, ctx, seats } = setup();
		const s = run(session, ctx, { type: 'Execute', seatId: seats[3], cause: 'newlywed' });
		expect(s.game.seats[seats[3]]).toMatchObject({ dead: true, deathCause: 'newlywed' });
		expect(s.game.today.entries[0]).toMatchObject({ kind: 'execution', died: true });
	});

	it('only logs executing a dead player, who does not die again', () => {
		const { session, ctx, seats } = setup();
		const s = run(session, ctx, { type: 'SetDead', seatId: seats[2], dead: true, cause: 'demon' });
		expect(warned(s, ctx, { type: 'Execute', seatId: seats[2] })).toEqual(['already-dead']);
		const after = run(s, ctx, { type: 'Execute', seatId: seats[2] });
		expect(after.game.seats[seats[2]].deathCause).toBe('demon');
		expect(after.game.today.entries[0]).toMatchObject({ kind: 'execution', died: false });
	});

	it('logs a player the Crooked Judge chose as executed and alive', () => {
		// Crooked Judge: the chosen player survives
		// execution tomorrow.
		const { session, ctx, seats } = setup();
		const s = run(session, ctx, {
			type: 'AddReminder',
			seatId: seats[3],
			reminder: { characterId: 'crookedjudge', label: 'Survives Execution' }
		});
		expect(warned(s, ctx, { type: 'Execute', seatId: seats[3] })).toEqual(['survives-execution']);
		const after = run(s, ctx, { type: 'Execute', seatId: seats[3] });
		expect(after.game.seats[seats[3]].dead).toBe(false);
		expect(after.game.today.entries[0]).toMatchObject({
			kind: 'execution',
			died: false,
			savedBy: { characterId: 'crookedjudge' }
		});
		// The Storyteller rules otherwise: they die.
		const ruled = run(s, ctx, { type: 'Execute', seatId: seats[3], dies: true });
		expect(ruled.game.seats[seats[3]].dead).toBe(true);
		// The token is no protection from the Demon.
		const outlaw = run(s, ctx, { type: 'SetDead', seatId: seats[3], dead: true, cause: 'demon' });
		expect(outlaw.game.seats[seats[3]].dead).toBe(true);
	});

	it("does not let the Landlady's tonight-only protection stop an execution", () => {
		// Landlady: "can't die tonight".
		const { session, ctx, seats } = setup();
		const s = run(
			session,
			ctx,
			{
				type: 'AddReminder',
				seatId: seats[3],
				reminder: { characterId: 'landlady', label: 'Safe' }
			},
			{ type: 'Execute', seatId: seats[3] }
		);
		expect(s.game.seats[seats[3]].dead).toBe(true);
	});

	it("applies the Peacemaker's save when the Storyteller picks it for a good player", () => {
		// Peacemaker: the Storyteller decides whether an
		// executed good player dies, so the grimoire never applies it unasked.
		const { session, ctx, seats } = setup();
		const s = run(session, ctx, {
			type: 'AssignCharacter',
			seatId: seats[1],
			characterId: 'peacemaker'
		});
		const plain = run(s, ctx, { type: 'Execute', seatId: seats[4] });
		expect(plain.game.seats[seats[4]].dead).toBe(true);
		expect(warned(s, ctx, { type: 'Execute', seatId: seats[4], savedBy: 'peacemaker' })).toEqual([
			'survives-execution'
		]);
		const saved = run(s, ctx, { type: 'Execute', seatId: seats[4], savedBy: 'peacemaker' });
		expect(saved.game.seats[seats[4]].dead).toBe(false);
		expect(saved.game.today.entries[0]).toMatchObject({
			died: false,
			savedBy: { characterId: 'peacemaker', seatId: seats[1] }
		});
	});

	it('warns, but still saves, when the pick does not cover the player', () => {
		// Peacemaker: only good players; the Storyteller
		// may still rule otherwise (warn, never lock).
		const { session, ctx, seats } = setup();
		const s = run(session, ctx, {
			type: 'AssignCharacter',
			seatId: seats[1],
			characterId: 'peacemaker'
		});
		expect(warned(s, ctx, { type: 'Execute', seatId: seats[3], savedBy: 'peacemaker' })).toEqual([
			'save-may-not-apply',
			'survives-execution'
		]);
		const saved = run(s, ctx, { type: 'Execute', seatId: seats[3], savedBy: 'peacemaker' });
		expect(saved.game.seats[seats[3]].dead).toBe(false);
	});

	it('keeps the executed Land Boss alive unasked', () => {
		// Land Boss: cannot die during the day.
		const { session, ctx, seats } = setup();
		const s = run(session, ctx, {
			type: 'AssignCharacter',
			seatId: seats[3],
			characterId: 'landboss'
		});
		const after = run(s, ctx, { type: 'Execute', seatId: seats[3] });
		expect(after.game.seats[seats[3]].dead).toBe(false);
		expect(after.game.today.entries[0]).toMatchObject({ savedBy: { characterId: 'landboss' } });
	});

	it('warns about a second execution in one day', () => {
		const { session, ctx, seats } = setup();
		const s = run(session, ctx, { type: 'Execute', seatId: seats[3] });
		expect(warned(s, ctx, { type: 'Execute', seatId: seats[1] })).toEqual(['already-executed']);
	});

	it('removing the execution brings the player back when they died by it', () => {
		const { session, ctx, seats } = setup();
		const s = run(
			session,
			ctx,
			{ type: 'Execute', seatId: seats[3] },
			{ type: 'SpendGhostVote', seatId: seats[3] }
		);
		const entryId = s.game.today.entries[0].entryId;
		const removed = run(s, ctx, { type: 'RemoveDayEntry', entryId });
		expect(removed.game.seats[seats[3]]).toMatchObject({ dead: false, ghostVoteUsed: false });
		expect(removed.game.today.entries).toEqual([]);
	});

	it('removing the execution leaves a death the Storyteller has since changed', () => {
		const { session, ctx, seats } = setup();
		const s = run(
			session,
			ctx,
			{ type: 'Execute', seatId: seats[3] },
			{ type: 'SetDeathCause', seatId: seats[3], cause: 'other' }
		);
		const entryId = s.game.today.entries[0].entryId;
		const removed = run(s, ctx, { type: 'RemoveDayEntry', entryId });
		expect(removed.game.seats[seats[3]]).toMatchObject({ dead: true, deathCause: 'other' });
	});
});

describe('Exile', () => {
	function withTraveller() {
		const { session, ctx, seats } = setup();
		const s = run(session, ctx, {
			type: 'AssignCharacter',
			seatId: seats[4],
			characterId: 'panhandler',
			alignment: 'good'
		});
		return { session: s, ctx, seats };
	}

	it('logs the exile and kills the Traveller by exile', () => {
		const { session, ctx, seats } = withTraveller();
		const s = run(session, ctx, { type: 'Exile', seatId: seats[4] });
		expect(s.game.seats[seats[4]]).toMatchObject({ dead: true, deathCause: 'exile' });
		expect(s.game.today.entries).toEqual([
			{ kind: 'exile', entryId: expect.any(String), seatId: seats[4], died: true }
		]);
		const removed = run(s, ctx, {
			type: 'RemoveDayEntry',
			entryId: s.game.today.entries[0].entryId
		});
		expect(removed.game.seats[seats[4]].dead).toBe(false);
	});

	it('is not an execution: an execution the same day is not a second one', () => {
		const { session, ctx, seats } = withTraveller();
		const s = run(session, ctx, { type: 'Exile', seatId: seats[4] });
		expect(warned(s, ctx, { type: 'Execute', seatId: seats[3] })).toEqual([]);
	});

	it('warns when exiling a player who is not a Traveller, or executing one who is', () => {
		const { session, ctx, seats } = withTraveller();
		expect(warned(session, ctx, { type: 'Exile', seatId: seats[3] })).toEqual(['not-traveller']);
		expect(warned(session, ctx, { type: 'Execute', seatId: seats[4] })).toEqual([
			'traveller-executed'
		]);
	});

	// Schoolteacher: "can't die" covers an exile too.
	it('keeps a protected Traveller alive, unless the Storyteller says they die', () => {
		const { session, ctx, seats } = withTraveller();
		const s = run(
			session,
			ctx,
			{ type: 'AssignCharacter', seatId: seats[3], characterId: 'schoolteacher' },
			{ type: 'AssignCharacter', seatId: seats[0], characterId: 'cardcounter' },
			{
				type: 'AddReminder',
				seatId: seats[4],
				reminder: { characterId: 'schoolteacher', label: 'Cannot Die' }
			}
		);
		expect(warned(s, ctx, { type: 'Exile', seatId: seats[4] })).toEqual(['survives-exile']);
		const exiled = run(s, ctx, { type: 'Exile', seatId: seats[4] });
		expect(exiled.game.seats[seats[4]].dead).toBe(false);
		expect(exiled.game.today.entries).toMatchObject([
			{ kind: 'exile', died: false, savedBy: { characterId: 'schoolteacher', seatId: seats[3] } }
		]);
		const dies = run(s, ctx, { type: 'Exile', seatId: seats[4], dies: true });
		expect(dies.game.seats[seats[4]]).toMatchObject({ dead: true, deathCause: 'exile' });
	});

	// Comedian: the Storyteller judges "funny".
	it("logs the Storyteller's pick of what kept them alive, warning when it may not apply", () => {
		const { session, ctx, seats } = withTraveller();
		const comedian = run(session, ctx, {
			type: 'AssignCharacter',
			seatId: seats[4],
			characterId: 'comedian',
			alignment: 'good'
		});
		expect(warned(comedian, ctx, { type: 'Exile', seatId: seats[4] })).toEqual([]);
		expect(warned(comedian, ctx, { type: 'Exile', seatId: seats[4], savedBy: 'comedian' })).toEqual(
			['survives-exile']
		);
		const kept = run(comedian, ctx, { type: 'Exile', seatId: seats[4], savedBy: 'comedian' });
		expect(kept.game.seats[seats[4]].dead).toBe(false);
		expect(kept.game.today.entries).toMatchObject([
			{ kind: 'exile', died: false, savedBy: { characterId: 'comedian', seatId: seats[4] } }
		]);
		// The beggar has no such ability: applied anyway, with a warning.
		expect(warned(session, ctx, { type: 'Exile', seatId: seats[4], savedBy: 'comedian' })).toEqual([
			'save-may-not-apply',
			'survives-exile'
		]);
	});
});

describe('UseAbility', () => {
	it('places the "No Ability" token for a once-per-game ability (Gunfighter)', () => {
		const { session, ctx, seats } = setup();
		const s = run(session, ctx, {
			type: 'UseAbility',
			seatId: seats[1],
			characterId: 'gunfighter'
		});
		const [token] = s.game.seats[seats[1]].reminders;
		expect(token).toMatchObject({ characterId: 'gunfighter', label: 'No Ability' });
		expect(s.game.today.entries).toEqual([
			{
				kind: 'ability',
				entryId: expect.any(String),
				seatId: seats[1],
				characterId: 'gunfighter',
				reminderId: token.reminderId
			}
		]);
		expect(undo(s).game.seats[seats[1]].reminders).toEqual([]);
	});

	// Gunfighter: the Gunfighter publicly chooses a player.
	it('logs the player the use was about', () => {
		const { session, ctx, seats } = setup();
		const s = run(session, ctx, {
			type: 'UseAbility',
			seatId: seats[1],
			characterId: 'gunfighter',
			on: seats[3]
		});
		expect(s.game.today.entries[0]).toMatchObject({ kind: 'ability', on: seats[3] });
	});

	// Battering Ram: May Not Nominate marks the nomination spent.
	it('places its own spent token when its rules name one (the Battering Ram)', () => {
		const { session, ctx, seats } = setup();
		const s = run(
			session,
			ctx,
			{ type: 'AssignCharacter', seatId: seats[0], characterId: 'batteringram' },
			{ type: 'UseAbility', seatId: seats[0], characterId: 'batteringram' }
		);
		expect(s.game.seats[seats[0]].reminders).toMatchObject([
			{ characterId: 'batteringram', label: 'May Not Nominate' }
		]);
	});

	it('only logs a use for a character with no such token', () => {
		const { session, ctx, seats } = setup();
		const s = run(session, ctx, {
			type: 'UseAbility',
			seatId: seats[4],
			characterId: 'barkeep'
		});
		expect(s.game.seats[seats[4]].reminders).toEqual([]);
		expect(s.game.today.entries[0]).toEqual({
			kind: 'ability',
			entryId: expect.any(String),
			seatId: seats[4],
			characterId: 'barkeep'
		});
	});

	it('warns when the token is already there, and does not place a second', () => {
		const { session, ctx, seats } = setup();
		const s = run(session, ctx, {
			type: 'UseAbility',
			seatId: seats[1],
			characterId: 'gunfighter'
		});
		expect(
			warned(s, ctx, { type: 'UseAbility', seatId: seats[1], characterId: 'gunfighter' })
		).toEqual(['already-used']);
		const twice = run(s, ctx, { type: 'UseAbility', seatId: seats[1], characterId: 'gunfighter' });
		expect(twice.game.seats[seats[1]].reminders).toHaveLength(1);
	});

	it('warns when the seat is not that character', () => {
		const { session, ctx, seats } = setup();
		expect(
			warned(session, ctx, { type: 'UseAbility', seatId: seats[0], characterId: 'gunfighter' })
		).toEqual(['not-seat-character']);
	});

	it('removing the use takes the token back off', () => {
		const { session, ctx, seats } = setup();
		const s = run(session, ctx, {
			type: 'UseAbility',
			seatId: seats[1],
			characterId: 'gunfighter'
		});
		const removed = run(s, ctx, {
			type: 'RemoveDayEntry',
			entryId: s.game.today.entries[0].entryId
		});
		expect(removed.game.seats[seats[1]].reminders).toEqual([]);
		expect(removed.game.today.entries).toEqual([]);
	});
});

describe('DayNote', () => {
	it('keeps long, multi-line text as written', () => {
		const { session, ctx, seats } = setup();
		const text = `Asked: is the Demon a neighbour of mine?\n\n${'Answered after a long think. '.repeat(200)}`;
		const s = run(session, ctx, { type: 'DayNote', characterId: 'lawyer', seatId: seats[2], text });
		expect(s.game.today.entries[0]).toEqual({
			kind: 'note',
			entryId: expect.any(String),
			characterId: 'lawyer',
			seatId: seats[2],
			text
		});
	});

	it('stores structured guesses, checked against seats and characters', () => {
		const { session, ctx, seats } = setup();
		const guesses = [
			{ seatId: seats[0], characterId: 'outlaw' },
			{ seatId: seats[3], characterId: 'railroadtycoon' }
		];
		const s = run(session, ctx, {
			type: 'DayNote',
			characterId: 'tipster',
			seatId: seats[4],
			text: '',
			guesses
		});
		expect(s.game.today.entries[0]).toMatchObject({ kind: 'note', guesses });
		expect(
			refused(session, ctx, {
				type: 'DayNote',
				characterId: 'tipster',
				text: '',
				guesses: [{ seatId: seats[0], characterId: 'nobody' }]
			})
		).toBe('unknown-character');
	});

	// Tipster: up to 5 guesses, a player more than once.
	it('keeps a player guessed as several characters, and warns past the Tipster’s 5', () => {
		const { session, ctx, seats } = setup();
		const pair = (seat: number, characterId: string) => ({ seatId: seats[seat], characterId });
		const five = [
			pair(0, 'outlaw'),
			pair(0, 'railroadtycoon'),
			pair(1, 'outlaw'),
			pair(2, 'outlaw'),
			pair(3, 'outlaw')
		];
		const note = (guesses: typeof five): Command => ({
			type: 'DayNote',
			characterId: 'tipster',
			text: '',
			guesses
		});
		const s = run(session, ctx, note(five));
		expect(s.game.today.entries[0]).toMatchObject({ kind: 'note', guesses: five });
		expect(warned(session, ctx, note(five))).toEqual([]);
		expect(warned(session, ctx, note([...five, pair(4, 'outlaw')]))).toEqual(['too-many-guesses']);
	});

	it('skips an empty note: nothing requires one', () => {
		const { session, ctx } = setup();
		expect(
			warned(session, ctx, { type: 'DayNote', characterId: 'rumourmonger', text: '  ' })
		).toEqual(['no-change']);
	});

	it('can be edited, and clearing it removes it', () => {
		const { session, ctx } = setup();
		let s = run(session, ctx, { type: 'DayNote', characterId: 'rumourmonger', text: 'first' });
		const entryId = s.game.today.entries[0].entryId;
		s = run(s, ctx, { type: 'EditDayNote', entryId, text: 'second' });
		expect(s.game.today.entries[0]).toMatchObject({ text: 'second' });
		s = run(s, ctx, { type: 'EditDayNote', entryId, text: '' });
		expect(s.game.today.entries).toEqual([]);
	});

	it('refuses to edit an entry that is not a note', () => {
		const { session, ctx, seats } = setup();
		const s = run(session, ctx, { type: 'Execute', seatId: seats[0] });
		const entryId = s.game.today.entries[0].entryId;
		expect(refused(s, ctx, { type: 'EditDayNote', entryId, text: 'x' })).toBe('wrong-entry-kind');
		expect(refused(s, ctx, { type: 'RemoveDayEntry', entryId: 'nope' })).toBe('unknown-entry');
	});
});

describe('RecordNightInfo', () => {
	it('places the reminder tokens and logs what was shown', () => {
		const { session, ctx, seats } = setup();
		const s = run(session, ctx, {
			type: 'RecordNightInfo',
			seatId: seats[4],
			characterId: 'barkeep',
			text: 'Ben or Cat is the Gunfighter',
			reminders: [
				{ seatId: seats[1], reminder: { characterId: 'barkeep', label: 'Citizen' } },
				{ seatId: seats[2], reminder: { characterId: 'barkeep', label: 'Wrong' } }
			]
		});
		const townsfolk = s.game.seats[seats[1]].reminders[0];
		const wrong = s.game.seats[seats[2]].reminders[0];
		expect(townsfolk.label).toBe('Citizen');
		expect(wrong.label).toBe('Wrong');
		expect(s.game.today.entries[0]).toEqual({
			kind: 'info',
			entryId: expect.any(String),
			seatId: seats[4],
			characterId: 'barkeep',
			text: 'Ben or Cat is the Gunfighter',
			reminderIds: [townsfolk.reminderId, wrong.reminderId]
		});
		const removed = run(s, ctx, {
			type: 'RemoveDayEntry',
			entryId: s.game.today.entries[0].entryId
		});
		expect(removed.game.seats[seats[1]].reminders).toEqual([]);
		expect(removed.game.seats[seats[2]].reminders).toEqual([]);
	});

	// Auditor: abnormal info is recorded with why.
	it('records why the info worked abnormally, and refuses an unknown reason', () => {
		const { session, ctx, seats } = setup();
		const s = run(session, ctx, {
			type: 'RecordNightInfo',
			seatId: seats[4],
			characterId: 'barkeep',
			text: 'Shown a lie',
			abnormal: [{ reason: 'poisoned', characterId: 'apothecary', seatId: seats[3] }]
		});
		expect(s.game.today.entries[0]).toMatchObject({
			abnormal: [{ reason: 'poisoned', characterId: 'apothecary', seatId: seats[3] }]
		});
		expect(
			refused(session, ctx, {
				type: 'RecordNightInfo',
				seatId: seats[4],
				characterId: 'barkeep',
				text: 'x',
				abnormal: [{ reason: 'bad' as 'other' }]
			})
		).toBe('invalid-abnormal');
	});
});

describe('NewDay', () => {
	it('closes the log into history and starts an empty one, undoably', () => {
		const { session, ctx, seats } = setup();
		const s = run(
			session,
			ctx,
			{ type: 'Nominate', nominator: seats[3], nominee: seats[1] },
			{ type: 'SetDayMark', mark: 'demon-voted', value: false }
		);
		const day = s.game.today;
		const next = run(s, ctx, { type: 'NewDay' });
		expect(next.game.today).toEqual({ entries: [] });
		expect(next.game.pastDays).toEqual([{ ...day, closedAt: expect.any(Number) }]);
		// The grimoire is untouched.
		expect(next.game.seats).toEqual(s.game.seats);
		expect(undo(next).game.today).toEqual(day);
		expect(undo(next).game.pastDays).toEqual([]);
	});

	// Snake Oil Seller: the information is for the day, set before
	// Dawn (Trevor, 2026-11-06), so New day keeps a note written overnight for that day.
	it('keeps a note written overnight for the coming day in the new day’s log', () => {
		const { session, ctx, seats } = setup();
		const s = run(
			session,
			ctx,
			{ type: 'AssignCharacter', seatId: seats[2], characterId: 'snakeoilseller' },
			{ type: 'DayNote', characterId: 'snakeoilseller', seatId: seats[2], text: 'True: yesterday' },
			{
				type: 'DayNote',
				characterId: 'snakeoilseller',
				seatId: seats[2],
				text: 'True: for today',
				forComingDay: true
			}
		);
		const ahead = s.game.today.entries[1];
		expect(ahead).toMatchObject({ kind: 'note', text: 'True: for today', forComingDay: true });
		const next = run(s, ctx, { type: 'NewDay' });
		expect(next.game.today.entries).toEqual([
			{
				kind: 'note',
				entryId: ahead.entryId,
				characterId: 'snakeoilseller',
				seatId: seats[2],
				text: 'True: for today'
			}
		]);
		expect(next.game.pastDays.at(-1)!.entries.map((e) => e.kind === 'note' && e.text)).toEqual([
			'True: yesterday'
		]);
		expect(undo(next).game.today).toEqual(s.game.today);
		// dayAhead is that same new day, worked out before Dawn.
		expect(dayAhead(s.game).today).toEqual(next.game.today);
		expect(dayAhead(s.game).pastDays.map((d) => d.entries)).toEqual(
			next.game.pastDays.map((d) => d.entries)
		);
	});

	// Star Witness: one guess a day, so a guess written for the
	// coming day doesn't count against the day ending.
	it('counts a note for the coming day towards that day, not the one ending', () => {
		const { session, ctx, seats } = setup();
		const s = run(session, ctx, {
			type: 'AssignCharacter',
			seatId: seats[2],
			characterId: 'starwitness'
		});
		const note = (forComingDay: boolean): Command => ({
			type: 'DayNote',
			characterId: 'starwitness',
			seatId: seats[2],
			text: '',
			guesses: [{ seatId: seats[0], characterId: 'outlaw' }],
			forComingDay
		});
		const once = run(s, ctx, note(false));
		expect(warned(once, ctx, note(false))).toEqual(['already-used']);
		expect(warned(once, ctx, note(true))).toEqual([]);
		expect(warned(run(once, ctx, note(true)), ctx, note(true))).toEqual(['already-used']);
	});

	it('warns, but goes ahead, when nothing was logged', () => {
		const { session, ctx } = setup();
		expect(warned(session, ctx, { type: 'NewDay' })).toEqual(['empty-day']);
	});

	// Poll Watcher and /Town_Crier (How to Run: each dawn,
	// the "not" token goes on and the other comes off).
	it('puts each day mark’s "no" token on at dawn, leaving the mark unset', () => {
		const { session, ctx, seats } = setup();
		const s = run(
			session,
			ctx,
			{ type: 'AssignCharacter', seatId: seats[2], characterId: 'pollwatcher' },
			{ type: 'AssignCharacter', seatId: seats[4], characterId: 'newspapereditor' },
			{ type: 'SetDayMark', mark: 'demon-voted', value: true }
		);
		const next = run(s, ctx, { type: 'NewDay' });
		const labels = (seat: string) => next.game.seats[seat].reminders.map((r) => r.label);
		expect(labels(seats[2])).toEqual(['Beast Not Voted']);
		expect(labels(seats[4])).toEqual(['Henchmen Not Nominated']);
		expect(next.game.today).toEqual({ entries: [] });
		expect(undo(next).game.seats[seats[2]].reminders.map((r) => r.label)).toEqual(['Beast Voted']);
	});
});
