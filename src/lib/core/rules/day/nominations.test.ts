/** Today's nominations, from the day log (Glossary, "Nomination"). */
import { describe, expect, it } from 'vitest';
import { dispatch, type Command } from '#lib/core/engine/index.ts';
import { castGame } from '#lib/core/model/fixtures.test-support.ts';
import { scenario } from '#lib/core/testing/scenario.ts';
import {
	characterNominationPrompts,
	nomineeChooses,
	extraExecutionOpen,
	extraNominationOpen,
	extraNominators,
	mayNominate,
	nominationMarks,
	nominationsPerDay,
	nominatorsAfterExecution,
	seatNominations,
	todaysNominations
} from './nominations.ts';

const nominate =
	(by: number, who: number) =>
	(s: string[]): Command => ({ type: 'Nominate', nominator: s[by], nominee: s[who] });

describe('todaysNominations', () => {
	it('lists who nominated whom today, in order', () => {
		const { session, seats } = castGame(
			['cardcounter', 'pianoplayer', 'outlaw'],
			nominate(0, 2),
			nominate(1, 0)
		);
		expect(todaysNominations(session.game)).toMatchObject([
			{ nominator: seats[0], nominee: seats[2] },
			{ nominator: seats[1], nominee: seats[0] }
		]);
	});

	it('starts afresh each day', () => {
		const { session } = castGame(['cardcounter', 'outlaw'], nominate(0, 1), { type: 'NewDay' });
		expect(todaysNominations(session.game)).toEqual([]);
	});
});

describe('seatNominations', () => {
	it('gives a seat the nomination it made and the one it received today', () => {
		const { session, seats } = castGame(
			['cardcounter', 'pianoplayer', 'outlaw'],
			nominate(0, 2),
			nominate(2, 1)
		);
		expect(seatNominations(session.game, seats[2])).toMatchObject({
			made: { nominator: seats[2], nominee: seats[1] },
			received: { nominator: seats[0], nominee: seats[2] }
		});
		expect(seatNominations(session.game, seats[1])).toMatchObject({
			received: { nominator: seats[2] }
		});
		expect(seatNominations(session.game, seats[1]).made).toBeUndefined();
	});
});

// Glossary ("Nomination"): dead players may not nominate.
// Ghost Rider: once the Demon has killed them, they may, twice
// a day (the Ghost Rider's rules file, `afterDeath`).
describe('mayNominate', () => {
	const die =
		(seat: number, cause?: 'demon' | 'execution' | 'outlaw') =>
		(s: string[]): Command => ({
			type: 'SetDead',
			seatId: s[seat],
			dead: true,
			...(cause ? { cause } : {})
		});

	it('lets the living nominate and not the dead', () => {
		const { session, ctx, seats } = castGame(
			['cardcounter', 'pianoplayer', 'outlaw'],
			die(1, 'demon')
		);
		expect(mayNominate(session.game, seats[0], ctx.characters)).toBe(true);
		expect(mayNominate(session.game, seats[1], ctx.characters)).toBe(false);
	});

	it('lets a Ghost Rider the Demon killed nominate', () => {
		const byDemon = castGame(['ghostrider', 'cardcounter', 'outlaw'], die(0, 'demon'));
		expect(mayNominate(byDemon.session.game, byDemon.seats[0], byDemon.ctx.characters)).toBe(true);
		const byImp = castGame(['ghostrider', 'cardcounter', 'outlaw'], die(0, 'outlaw'));
		expect(mayNominate(byImp.session.game, byImp.seats[0], byImp.ctx.characters)).toBe(true);
	});

	// Ghost Rider: poisoned when the Demon kills them, they gain nothing, even once the poison ends.
	it('does not let a Ghost Rider poisoned as the Demon killed them nominate', () => {
		const s = scenario(['ghostrider', 'apothecary', 'outlaw', 'cardcounter', 'pianoplayer'])
			.poisoned('ghostrider')
			.dies('ghostrider', 'outlaw');
		expect(mayNominate(s.game, s.seat('ghostrider'), s.characters)).toBe(false);
		const cured = s.do((at) => ({
			type: 'RemoveReminder',
			reminderId: at.game.seats[at.seat('ghostrider')].reminders[0].reminderId
		}));
		expect(mayNominate(cured.game, cured.seat('ghostrider'), cured.characters)).toBe(false);
		// Brought back to life and killed again while well, the power is gained.
		const again = cured
			.do((at) => ({ type: 'SetDead', seatId: at.seat('ghostrider'), dead: false }))
			.dies('ghostrider', 'outlaw');
		expect(mayNominate(again.game, again.seat('ghostrider'), again.characters)).toBe(true);
	});

	it('does not let an executed Ghost Rider nominate', () => {
		const { session, ctx, seats } = castGame(
			['ghostrider', 'cardcounter', 'outlaw'],
			die(0, 'execution')
		);
		expect(mayNominate(session.game, seats[0], ctx.characters)).toBe(false);
	});

	it('offers a Ghost Rider whose death has no recorded cause', () => {
		const { session, ctx, seats } = castGame(['ghostrider', 'cardcounter', 'outlaw'], die(0));
		expect(mayNominate(session.game, seats[0], ctx.characters)).toBe(true);
	});

	it('warns on a dead nominator, but not on a Ghost Rider the Demon killed', () => {
		const warned = (cast: string[]) => {
			const { session, ctx, seats } = castGame(cast, die(0, 'demon'));
			const result = dispatch(session, nominate(0, 2)(seats), ctx);
			return result.ok ? result.warnings.map((w) => w.code) : [];
		};
		expect(warned(['cardcounter', 'pianoplayer', 'outlaw'])).toContain('dead-nominator');
		expect(warned(['ghostrider', 'cardcounter', 'outlaw'])).not.toContain('dead-nominator');
	});

	it('lets a Ghost Rider the Demon killed nominate twice a day, and warns on a third', () => {
		const { session, ctx, seats } = castGame(
			['ghostrider', 'cardcounter', 'pianoplayer', 'outlaw'],
			die(0, 'demon'),
			nominate(0, 1),
			nominate(0, 2)
		);
		expect(nominationsPerDay(session.game, seats[0], ctx.characters)).toBe(2);
		expect(nominationsPerDay(session.game, seats[1], ctx.characters)).toBe(1);
		expect(seatNominations(session.game, seats[0]).allMade).toHaveLength(2);
		const third = dispatch(session, nominate(0, 3)(seats), ctx);
		expect(third.ok && third.warnings.map((w) => w.code)).toEqual(['already-nominated']);
	});

	it('gives a living Ghost Rider one nomination, like anyone', () => {
		const { session, ctx, seats } = castGame(
			['ghostrider', 'cardcounter', 'outlaw'],
			nominate(0, 1)
		);
		expect(nominationsPerDay(session.game, seats[0], ctx.characters)).toBe(1);
		const second = dispatch(session, nominate(0, 2)(seats), ctx);
		expect(second.ok && second.warnings.map((w) => w.code)).toEqual(['already-nominated']);
	});
});

// Encore Caller: after the day's first execution, the Encore Caller
// may nominate again, even having nominated, and may nominate a player already nominated today
// (the Encore Caller's rules file, `nominationsAfterExecution`).
describe('extraNominationOpen', () => {
	const execute =
		(seat: number) =>
		(s: string[]): Command => ({ type: 'Execute', seatId: s[seat] });
	const codes = (result: ReturnType<typeof dispatch>) =>
		result.ok ? result.warnings.map((w) => w.code) : ['refused'];

	it('lets the Encore Caller nominate once more after an execution, with no once-a-day limits', () => {
		const { session, ctx, seats } = castGame(
			['encorecaller', 'pianoplayer', 'deputy', 'outlaw'],
			nominate(0, 1),
			nominate(1, 2),
			execute(2)
		);
		expect(extraNominationOpen(session.game, seats[0], ctx.characters)).toBe(true);
		expect(extraNominationOpen(session.game, seats[1], ctx.characters)).toBe(false);
		// The Encore Caller nominated already, and Seat 2 was nominated already.
		const again = dispatch(session, nominate(0, 1)(seats), ctx);
		expect(codes(again)).toEqual([]);
		if (!again.ok) throw new Error('refused');
		expect(extraNominationOpen(again.session.game, seats[0], ctx.characters)).toBe(false);
		// Only once: a third nomination warns again.
		expect(codes(dispatch(again.session, nominate(0, 3)(seats), ctx))).toContain(
			'already-nominated'
		);
		// Others keep their limits.
		expect(codes(dispatch(session, nominate(1, 3)(seats), ctx))).toContain('already-nominated');
	});

	it('is closed before the day has an execution', () => {
		const { session, ctx, seats } = castGame(
			['encorecaller', 'pianoplayer', 'outlaw'],
			nominate(0, 1)
		);
		expect(extraNominationOpen(session.game, seats[0], ctx.characters)).toBe(false);
		expect(codes(dispatch(session, nominate(0, 2)(seats), ctx))).toContain('already-nominated');
	});
});

// Encore Caller: Execution offers to keep the day going while
// an execution would leave the Encore Caller's extra nomination to use.
describe('nominatorsAfterExecution', () => {
	it('names the Encore Caller once the chosen player would be executed', () => {
		const { session, ctx, seats } = castGame(
			['encorecaller', 'pianoplayer', 'outlaw'],
			nominate(0, 1)
		);
		expect(extraNominators(session.game, ctx.characters)).toEqual([seats[0]]);
		expect(
			nominatorsAfterExecution(session.game, { seatId: seats[1], dies: true }, ctx.characters)
		).toEqual([seats[0]]);
		// No execution chosen and none logged: nobody yet.
		expect(nominatorsAfterExecution(session.game, undefined, ctx.characters)).toEqual([]);
	});

	it('leaves out a Encore Caller the execution kills, and keeps one it saves', () => {
		const { session, ctx, seats } = castGame(['encorecaller', 'pianoplayer', 'outlaw']);
		expect(
			nominatorsAfterExecution(session.game, { seatId: seats[0], dies: true }, ctx.characters)
		).toEqual([]);
		expect(
			nominatorsAfterExecution(session.game, { seatId: seats[0], dies: false }, ctx.characters)
		).toEqual([seats[0]]);
	});

	it('reads a logged execution, and is empty once the extra nomination is used', () => {
		const execute = (s: string[]): Command => ({ type: 'Execute', seatId: s[1] });
		const logged = castGame(['encorecaller', 'pianoplayer', 'deputy', 'outlaw'], execute);
		expect(nominatorsAfterExecution(logged.session.game, undefined, logged.ctx.characters)).toEqual(
			[logged.seats[0]]
		);
		const used = castGame(
			['encorecaller', 'pianoplayer', 'deputy', 'outlaw'],
			execute,
			nominate(0, 2)
		);
		expect(nominatorsAfterExecution(used.session.game, undefined, used.ctx.characters)).toEqual([]);
	});

	it('is empty with no player who may nominate after an execution', () => {
		const { session, ctx, seats } = castGame(['cardcounter', 'pianoplayer', 'outlaw']);
		expect(extraNominators(session.game, ctx.characters)).toEqual([]);
		expect(
			nominatorsAfterExecution(session.game, { seatId: seats[1], dies: true }, ctx.characters)
		).toEqual([]);
	});
});

// Newlywed: the first time the Newlywed is nominated, a
// Townsfolk nominator is executed straight away (the Newlywed's rules file, `onNominated`).
describe('characterNominationPrompts', () => {
	const ask = (cast: string[], by: number, who: number) => {
		const { session, ctx, seats } = castGame(cast);
		return {
			seats,
			prompts: characterNominationPrompts(
				session.game,
				{ nominator: seats[by], nominee: seats[who] },
				ctx.characters
			)
		};
	};

	it('asks to execute a Townsfolk who nominates the Newlywed', () => {
		const { prompts, seats } = ask(['newlywed', 'cardcounter', 'outlaw'], 1, 0);
		expect(prompts).toEqual([
			{ kind: 'execute-nominator', characterId: 'newlywed', nominator: seats[1], nominee: seats[0] }
		]);
	});

	it('asks nothing when the nominator is not a Townsfolk, or the Newlywed is not nominated', () => {
		expect(ask(['newlywed', 'hiredhand', 'outlaw'], 1, 0).prompts).toEqual([]);
		expect(ask(['newlywed', 'cardcounter', 'outlaw'], 1, 2).prompts).toEqual([]);
	});

	it('asks about a Peeping Tom, who might register as a Townsfolk', () => {
		expect(ask(['newlywed', 'peepingtom', 'outlaw'], 1, 0).prompts).toHaveLength(1);
	});

	it('asks nothing once the Newlywed has used her ability, or while she is poisoned', () => {
		const used = (s: string[]): Command => ({
			type: 'UseAbility',
			seatId: s[0],
			characterId: 'newlywed'
		});
		const { session, ctx, seats } = castGame(['newlywed', 'cardcounter', 'outlaw'], used);
		expect(
			characterNominationPrompts(
				session.game,
				{ nominator: seats[1], nominee: seats[0] },
				ctx.characters
			)
		).toEqual([]);
		const poisoned = castGame(['newlywed', 'cardcounter', 'apothecary', 'outlaw'], (s) => ({
			type: 'AddReminder',
			seatId: s[0],
			reminder: { characterId: 'apothecary', label: 'Poisoned' }
		}));
		expect(
			characterNominationPrompts(
				poisoned.session.game,
				{ nominator: poisoned.seats[1], nominee: poisoned.seats[0] },
				poisoned.ctx.characters
			)
		).toEqual([]);
	});
});

// Defence Counsel: each nominee chooses a player to speak for them.
describe('nomineeChooses', () => {
	it('asks whom the nominee chose while the Defence Counsel is in play', () => {
		const { session, ctx, seats } = castGame(['cardcounter', 'pianoplayer', 'outlaw'], {
			type: 'AddRuleCharacter',
			characterId: 'defencecounsel'
		});
		expect(nomineeChooses(session.game, ctx.characters)).toEqual(['defencecounsel']);
		expect(
			characterNominationPrompts(
				session.game,
				{ nominator: seats[0], nominee: seats[2] },
				ctx.characters
			)
		).toEqual([
			{
				kind: 'nominee-chooses',
				characterId: 'defencecounsel',
				nominator: seats[0],
				nominee: seats[2]
			}
		]);
	});

	it('asks nothing without the Defence Counsel', () => {
		const { session, ctx } = castGame(['cardcounter', 'pianoplayer', 'outlaw']);
		expect(nomineeChooses(session.game, ctx.characters)).toEqual([]);
	});
});

describe('extraExecutionOpen', () => {
	// Encore Caller
	it("holds for the nominee of the Encore Caller's extra nomination, until someone is executed", () => {
		const s = scenario(['encorecaller', 'cardcounter', 'hexer', 'retiredranger', 'bodyhopper'])
			.do((at) => ({ type: 'SetAlignment', seatId: at.seat('encorecaller'), alignment: 'good' }))
			.nominate('cardcounter', 'hexer');
		expect(extraExecutionOpen(s.game, s.seat('hexer'), s.characters)).toBe(false);
		const extra = s.execute('hexer').nominate('encorecaller', 'retiredranger');
		expect(extraExecutionOpen(extra.game, extra.seat('retiredranger'), extra.characters)).toBe(
			true
		);
		const done = extra.execute('retiredranger');
		expect(extraExecutionOpen(done.game, done.seat('retiredranger'), done.characters)).toBe(false);
	});
});

describe('nominees who nominate', () => {
	// Stampede
	it("lets a dead nominee nominate once, only while the Stampede's Day 3 reminder is in play", () => {
		const s = scenario(['cardcounter', 'stampede', 'stampede', 'pianoplayer', 'deputy']).newDay();
		const killed = s.nominate('cardcounter', 1).dies(1, 'stampede');
		expect(mayNominate(killed.game, killed.seat(1), killed.characters)).toBe(false);
		const day3 = s.reminder(2, 'stampede', 'Day 3').nominate('cardcounter', 1).dies(1, 'stampede');
		expect(nominationsPerDay(day3.game, day3.seat(1), day3.characters)).toBe(1);
		const used = day3.nominate(1, 2);
		expect(mayNominate(used.game, used.seat(1), used.characters)).toBe(false);
	});
});

describe('the Hexer curse', () => {
	// Hexer
	it('asks to kill a cursed nominator only while the Hexer has her ability', () => {
		const s = scenario(['hexer', 'cardcounter', 'pianoplayer', 'outlaw', 'deputy', 'retiredranger'])
			.reminder('cardcounter', 'hexer', 'Cursed')
			.newDay();
		const nomination = { nominator: s.seat('cardcounter'), nominee: s.seat('pianoplayer') };
		expect(characterNominationPrompts(s.game, nomination, s.characters)).toEqual([
			{ kind: 'kills-nominator', characterId: 'hexer', ...nomination }
		]);
		const other = { nominator: s.seat('pianoplayer'), nominee: s.seat('cardcounter') };
		expect(characterNominationPrompts(s.game, other, s.characters)).toEqual([]);
		const dead = s.dies('hexer');
		expect(characterNominationPrompts(dead.game, nomination, dead.characters)).toEqual([]);
	});
});

// Glossary ("Nomination"): each player may nominate once and
// be nominated once a day, and dead players may not nominate.
describe('nominationMarks', () => {
	it('marks who nominated and who was nominated today, and no nominating mark on the dead', () => {
		const { session, ctx, seats } = castGame(
			['cardcounter', 'pianoplayer', 'outlaw'],
			nominate(0, 2),
			(s): Command => ({ type: 'SetDead', seatId: s[1], dead: true })
		);
		const marks = nominationMarks(session.game, ctx.characters);
		expect(marks(seats[0])).toEqual({ made: true, received: false });
		expect(marks(seats[2])).toEqual({ made: false, received: true });
		expect(marks(seats[1])).toEqual({ made: undefined, received: false });
	});
});
