/**
 * Game end conditions. Each scenario paraphrases a wiki page:
 * - Glossary ("Demon", "Evil": Travellers don't count)
 * - Folk Hero, /Evil_Twin, /Scarlet_Woman, /Silent Partner, /Outlaw
 * - Liar King, /Saloon Owner, /Doomsday Train, /Intimidator, /Rainmaker
 * - Jinxed Coin, /Revenant, /Blood Brother, /Fang_Gu, /Lil%27_Monsta, /The Posse
 * - Bungler, /Runaway Heiress, /Bluffer, /Star Witness
 */
import { describe, expect, it } from 'vitest';
import type { Command } from '#lib/core/engine/index.ts';
import { parseCharacter } from '#lib/core/data/parse.ts';
import { Issues } from '#lib/core/data/validate.ts';
import {
	castGame,
	newGame,
	run,
	testCharacters as characters,
	testContext
} from '#lib/core/model/fixtures.test-support.ts';
import {
	gameEnds,
	promptable,
	starPass,
	suggestedWinner,
	type GameEndOptions
} from './game-end.ts';

type Step = Command | ((s: string[]) => Command);

const dead =
	(i: number, cause = 'demon') =>
	(s: string[]): Command => ({ type: 'SetDead', seatId: s[i], dead: true, cause });
const execute =
	(i: number) =>
	(s: string[]): Command => ({ type: 'Execute', seatId: s[i] });
const exile =
	(i: number) =>
	(s: string[]): Command => ({ type: 'Exile', seatId: s[i] });
const nominate =
	(by: number, who: number) =>
	(s: string[]): Command => ({ type: 'Nominate', nominator: s[by], nominee: s[who] });
const remind =
	(i: number, characterId: string, label: string) =>
	(s: string[]): Command => ({
		type: 'AddReminder',
		seatId: s[i],
		reminder: { characterId, label }
	});
const align =
	(i: number, alignment: 'good' | 'evil') =>
	(s: string[]): Command => ({ type: 'SetAlignment', seatId: s[i], alignment });
const newDay: Command = { type: 'NewDay' };

function ends(cast: string[], steps: Step[] = [], options: GameEndOptions = {}) {
	const { session, seats } = castGame(cast, ...steps);
	return { ends: gameEnds(session.game, characters, options), seats };
}

const TB = ['barkeep', 'cardcounter', 'pianoplayer', 'deputy', 'folkhero', 'apothecary', 'outlaw'];

describe('core rules (Glossary)', () => {
	it('nothing ends while the Demon lives and 3 or more are alive', () => {
		expect(ends(TB).ends).toEqual([]);
	});

	it('nothing is checked before a seat has a character', () => {
		const { session } = castGame([]);
		expect(gameEnds(session.game, characters)).toEqual([]);
	});

	it('the Demon dying wins it for good', () => {
		const { ends: e, seats } = ends(TB, [execute(6)]);
		expect(e).toMatchObject([{ rule: 'demon-dead', winner: 'good', seats: [seats[6]], holds: [] }]);
		expect(suggestedWinner(e)).toBe('good');
	});

	it('just 2 alive wins it for evil, unless the Demon died', () => {
		const deaths = [0, 1, 2, 3, 4].map((i) => dead(i));
		expect(ends(TB, deaths).ends).toMatchObject([{ rule: 'two-alive', winner: 'evil' }]);
		const both = ends(TB, [...deaths, execute(6)]).ends;
		expect(both.map((e) => e.rule)).toEqual(['demon-dead']);
	});

	it('Travellers do not count towards the 2 alive', () => {
		const cast = ['cardcounter', 'pianoplayer', 'deputy', 'apothecary', 'outlaw', 'quickdraw'];
		const steps = [dead(0), dead(1), dead(2), align(5, 'good')];
		expect(ends(cast, steps).ends).toMatchObject([{ rule: 'two-alive', winner: 'evil' }]);
	});

	it('exiling a Traveller who is the Demon is still the Demon dying', () => {
		const cast = ['cardcounter', 'pianoplayer', 'deputy', 'apothecary', 'panhandler'];
		const steps = [
			align(4, 'evil'),
			(s: string[]): Command => ({
				type: 'SetOverride',
				seatId: s[4],
				override: { field: 'character', value: 'outlaw' }
			}),
			exile(4)
		];
		expect(ends(cast, steps).ends).toMatchObject([{ rule: 'demon-dead', winner: 'good' }]);
	});

	it("the Revenant's first death leaves it alive (Revenant)", () => {
		const cast = ['cardcounter', 'pianoplayer', 'deputy', 'apothecary', 'revenant'];
		expect(ends(cast, [remind(4, 'revenant', 'Dead')]).ends).toEqual([]);
	});

	it('the Revenant marked dead the first time still lives (Revenant)', () => {
		const cast = ['cardcounter', 'pianoplayer', 'deputy', 'apothecary', 'revenant'];
		expect(ends(cast, [execute(4)]).ends).toEqual([]);
		// Only 2 others alive: it still lives, so evil hasn't won either.
		expect(ends(cast, [dead(0), dead(1), execute(4)]).ends).toEqual([]);
	});

	it('the Revenant dying after its first death, or while poisoned, ends it (Revenant)', () => {
		const cast = ['cardcounter', 'pianoplayer', 'deputy', 'apothecary', 'revenant'];
		const again = ends(cast, [remind(4, 'revenant', 'Dead'), execute(4)]).ends;
		expect(again).toMatchObject([{ rule: 'demon-dead', winner: 'good', holds: [] }]);
		const poisoned = ends(cast, [remind(4, 'apothecary', 'Poisoned'), execute(4)]).ends;
		expect(poisoned).toMatchObject([{ rule: 'demon-dead', winner: 'good' }]);
	});

	it('the Blood Brother dies only with its host (Blood Brother)', () => {
		const cast = ['cardcounter', 'pianoplayer', 'deputy', 'apothecary', 'bloodbrother'];
		const host = remind(0, 'bloodbrother', 'Poisoned');
		expect(ends(cast, [host, execute(4)]).ends).toEqual([]);
		expect(ends(cast, [host, dead(0), dead(4)]).ends).toMatchObject([
			{ rule: 'demon-dead', winner: 'good' }
		]);
	});

	it("Baby in the Basket's babysitter dying ends it: the Demon is dead (Baby in the Basket)", () => {
		const cast = ['cardcounter', 'pianoplayer', 'deputy', 'apothecary', 'bluffer'];
		const steps = [remind(4, 'babyinthebasket', 'Is The Beast'), execute(4)];
		expect(ends(cast, steps).ends).toMatchObject([{ rule: 'demon-dead', winner: 'good' }]);
	});

	it('every The Posse must be dead (The Posse)', () => {
		const cast = ['cardcounter', 'pianoplayer', 'deputy', 'theposse', 'theposse', 'theposse'];
		expect(ends(cast, [dead(3), dead(4)]).ends).toEqual([]);
		expect(ends(cast, [dead(3), dead(4), execute(5)]).ends).toMatchObject([
			{ rule: 'demon-dead', winner: 'good' }
		]);
	});
});

describe('Folk Hero', () => {
	it('executed: its team loses', () => {
		const { ends: e, seats } = ends(TB, [execute(4)]);
		expect(e).toMatchObject([
			{ rule: 'executed-loses', winner: 'evil', seats: [seats[4]], holds: [] }
		]);
	});

	// An execution by an ability is one too.
	it("executed by a character's ability loses", () => {
		expect(ends(TB, [dead(4, 'circuitjudge')]).ends).toMatchObject([{ rule: 'executed-loses' }]);
	});

	// Trevor, 2026-12-29: "couldn't it just be When you are executed: Your team loses."
	it('executed and saved: its team still loses, that day only', () => {
		const cast = ['barkeep', 'crookedjudge', 'pianoplayer', 'deputy', 'folkhero', 'outlaw'];
		const saved = (s: string[]): Command => ({
			type: 'Execute',
			seatId: s[4],
			savedBy: 'crookedjudge'
		});
		const { ends: e, seats } = ends(cast, [saved]);
		expect(e).toMatchObject([{ rule: 'executed-loses', winner: 'evil', seats: [seats[4]] }]);
		expect(ends(cast, [saved, newDay]).ends).toEqual([]);
	});

	it('killed another way: the game goes on', () => {
		expect(ends(TB, [dead(4, 'quickdraw')]).ends).toEqual([]);
	});

	it('an evil Folk Hero executed loses for evil', () => {
		expect(ends(TB, [align(4, 'evil'), execute(4)]).ends).toMatchObject([
			{ rule: 'executed-loses', winner: 'good' }
		]);
	});

	it("poisoned: the Storyteller's call", () => {
		const e = ends(TB, [remind(4, 'apothecary', 'Poisoned'), execute(4)]).ends;
		expect(e).toMatchObject([
			{ rule: 'executed-loses', holds: [{ rule: 'impaired', characterId: 'folkhero' }] }
		]);
		expect(suggestedWinner(e)).toBeUndefined();
	});
});

describe('Rival', () => {
	const cast = ['barkeep', 'cardcounter', 'pianoplayer', 'deputy', 'rival', 'outlaw'];
	const twin = remind(1, 'rival', 'Twin');

	it('good twin executed: evil wins', () => {
		const { ends: e, seats } = ends(cast, [twin, execute(1)]);
		expect(e).toMatchObject([
			{ rule: 'marked-executed', winner: 'evil', seats: [seats[1], seats[4]] }
		]);
	});

	it('good twin killed at night: the game goes on', () => {
		expect(ends(cast, [twin, dead(1)]).ends).toEqual([]);
	});

	it('Demon dead while both twins live: good cannot win yet', () => {
		const { ends: e, seats } = ends(cast, [twin, execute(5)]);
		expect(e).toMatchObject([
			{ rule: 'demon-dead', holds: [{ rule: 'marked-alive', seats: [seats[4], seats[1]] }] }
		]);
		expect(suggestedWinner(e)).toBeUndefined();
	});

	it('the Rival executed first: a later Demon death wins for good', () => {
		const e = ends(cast, [twin, execute(4), newDay, execute(5)]).ends;
		expect(e).toMatchObject([{ rule: 'demon-dead', holds: [] }]);
		// Its ability is gone, so the good twin's execution no longer wins it for evil.
		expect(ends(cast, [twin, execute(4), newDay, execute(1)]).ends).toEqual([]);
	});
});

describe('Right Hand', () => {
	it('5 or more alive when the Demon dies: she may become the Demon', () => {
		const cast = ['cardcounter', 'pianoplayer', 'deputy', 'saloonowner', 'righthand', 'outlaw'];
		expect(ends(cast, [execute(5)]).ends).toMatchObject([
			{ rule: 'demon-dead', holds: [{ rule: 'becomes-demon' }] }
		]);
	});

	it('fewer, counting no Travellers: the game ends', () => {
		const cast = ['cardcounter', 'pianoplayer', 'deputy', 'righthand', 'outlaw', 'quickdraw'];
		const e = ends(cast, [align(5, 'good'), dead(0), execute(4)]).ends;
		expect(e).toMatchObject([{ rule: 'demon-dead', holds: [] }]);
	});

	it('once she has taken over, she is the Demon', () => {
		const cast = ['cardcounter', 'pianoplayer', 'deputy', 'saloonowner', 'righthand', 'outlaw'];
		expect(ends(cast, [execute(5), remind(4, 'righthand', 'Is The Beast')]).ends).toEqual([]);
	});
});

describe('Outlaw', () => {
	it('killing itself with a Minion alive: a Minion may become the Outlaw', () => {
		const { ends: e, seats } = ends(TB, [dead(6, 'outlaw')]);
		expect(e).toMatchObject([
			{ rule: 'demon-dead', holds: [{ rule: 'death-passes', seats: [seats[5]] }] }
		]);
	});

	it('offers the star pass to the living Minions, the Right Hand first', () => {
		const { session, seats } = castGame(TB, dead(6, 'outlaw'));
		expect(starPass(session.game, characters)).toEqual({
			characterId: 'outlaw',
			heirs: [seats[5]]
		});
		// Executed, or with no Minion alive, there is no star pass.
		expect(starPass(castGame(TB, execute(6)).session.game, characters)).toBeUndefined();
		expect(
			starPass(castGame(TB, dead(5), dead(6, 'outlaw')).session.game, characters)
		).toBeUndefined();
		// With 5 or more alive, the Right Hand becomes the Demon
		// (Right Hand).
		const cast = [
			'cardcounter',
			'pianoplayer',
			'deputy',
			'saloonowner',
			'apothecary',
			'righthand',
			'outlaw'
		];
		const sw = castGame(cast, dead(6, 'outlaw'));
		expect(starPass(sw.session.game, characters)).toEqual({
			characterId: 'outlaw',
			heirs: [sw.seats[5], sw.seats[4]],
			preferred: sw.seats[5],
			preferredBy: 'righthand'
		});
		// Once a Minion is the Outlaw, a Demon lives again.
		const passed = castGame(TB, dead(6, 'outlaw'), (s) => ({
			type: 'AssignCharacter',
			seatId: s[5],
			characterId: 'outlaw'
		}));
		expect(starPass(passed.session.game, characters)).toBeUndefined();
	});
});

describe('Body Hopper', () => {
	const cast = ['cardcounter', 'pianoplayer', 'deputy', 'loner', 'apothecary', 'bodyhopper'];

	it('dying by its own kill with an Outsider alive: the Outsider may become the Body Hopper', () => {
		const { ends: e, seats } = ends(cast, [dead(5, 'bodyhopper')]);
		expect(e).toMatchObject([
			{ rule: 'demon-dead', holds: [{ rule: 'death-passes', seats: [seats[3]] }] }
		]);
	});

	it('offers its jump to the living Outsiders, until it has jumped once', () => {
		const { session, seats } = castGame(
			cast,
			remind(5, 'bodyhopper', 'Once'),
			dead(5, 'bodyhopper')
		);
		expect(starPass(session.game, characters)).toEqual({
			characterId: 'bodyhopper',
			heirs: [seats[3]]
		});
		const jumped = castGame(cast, remind(3, 'bodyhopper', 'Once'), dead(5, 'bodyhopper'));
		expect(starPass(jumped.session.game, characters)).toBeUndefined();
	});

	it('after it has jumped once, its death ends it', () => {
		const e = ends(cast, [remind(3, 'bodyhopper', 'Once'), dead(5, 'bodyhopper')]).ends;
		expect(e).toMatchObject([{ rule: 'demon-dead', holds: [] }]);
	});

	it('jumping now: its "Once" on itself as it dies is this jump, so the game goes on', () => {
		// Trevor's report (2026-10-27): Once, then Dead, on the Body Hopper asked to end the game.
		const { ends: e, seats } = ends(cast, [remind(5, 'bodyhopper', 'Once'), dead(5, 'bodyhopper')]);
		expect(e).toMatchObject([
			{ rule: 'demon-dead', holds: [{ rule: 'death-passes', seats: [seats[3]] }] }
		]);
		expect(promptable(e)).toEqual([]);
	});

	it('the Body Hopper it jumped into dies by its own kill: no second jump', () => {
		// The old Body Hopper, dead, kept its "Once"; seat 6 became the Body Hopper; a Bungler lives.
		const e = ends(
			[
				'cardcounter',
				'pianoplayer',
				'deputy',
				'loner',
				'apothecary',
				'bodyhopper',
				'bodyhopper',
				'bungler'
			],
			[remind(5, 'bodyhopper', 'Once'), dead(5, 'bodyhopper'), dead(6, 'bodyhopper')]
		);
		expect(e.ends).toMatchObject([{ rule: 'demon-dead', holds: [] }]);
	});
});

describe('Silent Partner', () => {
	const cast = ['barkeep', 'cardcounter', 'pianoplayer', 'deputy', 'silentpartner', 'outlaw'];

	it('Demon executed: play one more day', () => {
		const e = ends(cast, [newDay, execute(5)]).ends;
		expect(e).toMatchObject([{ rule: 'demon-dead', holds: [{ rule: 'extra-day' }] }]);
	});

	it('a good player executed on the extra day: evil wins', () => {
		const e = ends(cast, [newDay, execute(5), newDay, execute(0)]).ends;
		expect(e).toMatchObject([{ rule: 'extra-day', winner: 'evil', day: 2 }]);
	});

	it('an evil player executed on the extra day: good wins', () => {
		const e = ends(cast, [newDay, execute(5), newDay, execute(4)]).ends;
		expect(e).toMatchObject([{ rule: 'extra-day', winner: 'good' }]);
	});

	it('nobody executed on the extra day: good wins', () => {
		const steps = [newDay, execute(5), newDay];
		expect(ends(cast, steps).ends).toMatchObject([{ holds: [{ rule: 'extra-day' }] }]);
		expect(ends(cast, steps, { dayEnded: true }).ends).toMatchObject([
			{ rule: 'extra-day', winner: 'good', seats: [] }
		]);
	});

	it('a Demon killed at night ends it as usual', () => {
		expect(ends(cast, [dead(5, 'gunfighter')]).ends).toMatchObject([
			{ rule: 'demon-dead', holds: [] }
		]);
	});
});

describe('Liar King', () => {
	const cast = ['cardcounter', 'pianoplayer', 'deputy', 'saloonowner', 'apothecary', 'liarking'];

	it('a day with no execution: evil wins', () => {
		expect(ends(cast, [newDay, newDay]).ends).toMatchObject([
			{ rule: 'day-without-execution', winner: 'evil', day: 1 }
		]);
		expect(ends(cast, [newDay], { dayEnded: true }).ends).toMatchObject([
			{ rule: 'day-without-execution' }
		]);
	});

	it('an execution that day: the game goes on', () => {
		expect(ends(cast, [newDay, execute(0), newDay]).ends).toEqual([]);
		expect(ends(cast, [newDay]).ends).toEqual([]);
	});

	it('an exile is not an execution', () => {
		const traveller = [...cast, 'quickdraw'];
		const steps = [align(6, 'good'), newDay, exile(6), newDay];
		expect(ends(traveller, steps).ends).toMatchObject([{ rule: 'day-without-execution' }]);
	});
});

describe('Saloon Owner', () => {
	const cast = ['cardcounter', 'pianoplayer', 'deputy', 'saloonowner', 'apothecary', 'outlaw'];
	const three = [newDay, dead(0), dead(1), dead(4)];

	it('3 alive and no execution at dusk: the Saloon Owner’s team wins', () => {
		expect(ends(cast, three).ends).toEqual([]);
		expect(ends(cast, three, { dayEnded: true }).ends).toMatchObject([
			{ rule: 'alive-at-dusk', winner: 'good', day: 1 }
		]);
	});

	it('an execution today, or the Saloon Owner dead: no win', () => {
		expect(ends(cast, [newDay, dead(0), dead(1), execute(4)], { dayEnded: true }).ends).toEqual([]);
		expect(ends(cast, [newDay, dead(0), dead(1), dead(3)], { dayEnded: true }).ends).toEqual([]);
	});

	it('Travellers count towards the 3', () => {
		const steps = [...three, align(6, 'good')];
		expect(ends([...cast, 'quickdraw'], steps, { dayEnded: true }).ends).toEqual([]);
	});
});

describe('Doomsday Train', () => {
	const cast = [
		'barkeep',
		'cardcounter',
		'pianoplayer',
		'deputy',
		'saloonowner',
		'apothecary',
		'doomsdaytrain'
	];

	it('a second good player executed: evil wins', () => {
		expect(ends(cast, [newDay, execute(0)]).ends).toEqual([]);
		const { ends: e, seats } = ends(cast, [newDay, execute(0), newDay, execute(1)]);
		expect(e).toMatchObject([
			{ rule: 'executions-of-alignment', winner: 'evil', seats: [seats[0], seats[1]] }
		]);
	});

	it('evil executions do not count', () => {
		expect(ends(cast, [newDay, execute(0), newDay, execute(5)]).ends).toEqual([]);
	});

	it('alive at the end of day 5: evil wins', () => {
		const five = [newDay, newDay, newDay, newDay, newDay];
		expect(ends(cast, five).ends).toEqual([]);
		expect(ends(cast, five, { dayEnded: true }).ends).toMatchObject([
			{ rule: 'survives-day', winner: 'evil', day: 5 }
		]);
		expect(ends(cast, [...five, newDay]).ends).toMatchObject([{ rule: 'survives-day' }]);
	});
});

describe('Intimidator', () => {
	const cast = ['barkeep', 'hiredhand', 'pianoplayer', 'deputy', 'intimidator', 'outlaw'];
	const fear = remind(1, 'intimidator', 'Fear');

	it('nominates and executes the chosen player: their team loses', () => {
		const e = ends(cast, [fear, newDay, nominate(4, 1), execute(1)]).ends;
		expect(e).toMatchObject([{ rule: 'nominated-marked-executed', winner: 'evil' }]);
	});

	it("someone else's nominee executed: no win", () => {
		expect(ends(cast, [fear, newDay, nominate(0, 1), execute(1)]).ends).toEqual([]);
	});

	it('an evil chosen player executed: good wins', () => {
		const steps = [remind(5, 'intimidator', 'Fear'), newDay, nominate(4, 5), execute(5)];
		// The Outlaw dying wins it for good too; both are listed.
		expect(ends(cast, steps).ends.map((e) => [e.rule, e.winner])).toEqual([
			['demon-dead', 'good'],
			['nominated-marked-executed', 'good']
		]);
	});
});

describe('Rainmaker', () => {
	const cast = ['barkeep', 'cardcounter', 'pianoplayer', 'deputy', 'rainmaker'];

	it('no Demon yet: the game goes on while the Rainmaker lives', () => {
		expect(ends(cast).ends).toEqual([]);
	});

	it('the Rainmaker dies before summoning: good wins', () => {
		expect(ends(cast, [newDay, execute(4)]).ends).toMatchObject([
			{ rule: 'dead-without-demon', winner: 'good' }
		]);
	});
});

describe('Jinxed Coin', () => {
	const cast = ['barkeep', 'folkhero', 'jinxedcoin', 'deputy', 'apothecary', 'outlaw'];

	it('flips the result, even when dead', () => {
		const { ends: e, seats } = ends(cast, [dead(2), execute(1)]);
		expect(e).toMatchObject([
			{
				rule: 'executed-loses',
				winner: 'good',
				flippedBy: { characterId: 'jinxedcoin', seatId: seats[2] }
			}
		]);
		expect(suggestedWinner(e)).toBe('good');
	});

	it('poisoned: no flip', () => {
		const e = ends(cast, [remind(2, 'apothecary', 'Poisoned'), execute(5)]).ends;
		expect(e).toMatchObject([{ rule: 'demon-dead', winner: 'good' }]);
		expect(e[0].flippedBy).toBeUndefined();
	});
});

describe('Binary Supernovae (https://beardytas.com/garden-of-djinn/binary-supernovae/)', () => {
	// Two Demons; good wins as soon as one of them dies by execution.
	const TWO = ['barkeep', 'cardcounter', 'pianoplayer', 'deputy', 'apothecary', 'outlaw', 'outlaw'];
	const rule = { demonExecutedBy: 'Binary Supernovae' };

	it('one Demon executed: good wins, though the other lives', () => {
		const { ends: e, seats } = ends(TWO, [execute(5)], rule);
		expect(e).toMatchObject([
			{
				rule: 'demon-executed',
				winner: 'good',
				seats: [seats[5]],
				ruleName: 'Binary Supernovae',
				holds: []
			}
		]);
	});

	it('a Demon killed another way: the game goes on', () => {
		expect(ends(TWO, [dead(5)], rule).ends).toEqual([]);
	});

	it('a living Silent Partner may keep it going, as the rule page allows', () => {
		const cast = [
			'barkeep',
			'cardcounter',
			'pianoplayer',
			'deputy',
			'silentpartner',
			'outlaw',
			'outlaw'
		];
		const e = ends(cast, [execute(5)], rule).ends;
		expect(e.find((x) => x.rule === 'demon-executed')?.holds).toMatchObject([
			{ rule: 'extra-day' }
		]);
		expect(promptable(e).some((x) => x.rule === 'demon-executed')).toBe(false);
	});

	it('without the rule, one executed Demon of two ends nothing', () => {
		expect(ends(TWO, [execute(5)]).ends).toEqual([]);
	});
});

describe('Bungler and Runaway Heiress: a logged use on a player (used-on-loses)', () => {
	const use =
		(i: number, characterId: string, on: number) =>
		(s: string[]): Command => ({ type: 'UseAbility', seatId: s[i], characterId, on: s[on] });
	const KLUTZ = ['bungler', 'cardcounter', 'pianoplayer', 'apothecary', 'outlaw'];

	// Bungler: choosing a good player changes nothing.
	it('a Bungler choosing a good player ends nothing', () => {
		expect(ends(KLUTZ, [dead(0), use(0, 'bungler', 1)]).ends).toEqual([]);
	});

	it('a Bungler choosing an evil player loses for good', () => {
		const { ends: found, seats } = ends(KLUTZ, [dead(0), use(0, 'bungler', 3)]);
		expect(found).toMatchObject([
			{ rule: 'used-on-loses', winner: 'evil', characterId: 'bungler', seats: [seats[3], seats[0]] }
		]);
		expect(promptable(found)).toHaveLength(1);
	});

	// The same page: an evil Bungler choosing an evil player loses for evil.
	it('an evil Bungler choosing an evil player loses for evil', () => {
		const { ends: found } = ends(KLUTZ, [align(0, 'evil'), dead(0), use(0, 'bungler', 4)]);
		expect(found).toMatchObject([{ rule: 'used-on-loses', winner: 'good' }]);
	});

	it('only the first choice counts', () => {
		expect(ends(KLUTZ, [dead(0), use(0, 'bungler', 1), use(0, 'bungler', 4)]).ends).toEqual([]);
	});

	it('a poisoned Bungler may not end it: listed, but no prompt', () => {
		const { ends: found } = ends(KLUTZ, [
			remind(0, 'apothecary', 'Poisoned'),
			dead(0),
			use(0, 'bungler', 4)
		]);
		expect(found).toMatchObject([{ rule: 'used-on-loses', holds: [{ rule: 'impaired' }] }]);
		expect(promptable(found)).toEqual([]);
	});

	// Runaway Heiress: the Demon pretending to be a Minion doesn't
	// count; a Minion's guess does.
	it('a Runaway Heiress guessed by the Demon ends nothing, by a Minion loses for good', () => {
		const cast = ['runawayheiress', 'cardcounter', 'pianoplayer', 'apothecary', 'outlaw'];
		expect(ends(cast, [use(0, 'runawayheiress', 4)]).ends).toEqual([]);
		expect(ends(cast, [use(0, 'runawayheiress', 3)]).ends).toMatchObject([
			{ rule: 'used-on-loses', winner: 'evil', characterId: 'runawayheiress' }
		]);
	});
});

describe('Bluffer', () => {
	const cast = ['bluffer', 'cardcounter', 'pianoplayer', 'deputy', 'outlaw'];

	it('executed without a claim, the game goes on', () => {
		expect(ends(cast, [execute(0)]).ends).toEqual([]);
	});

	it('executed with its Claimed reminder, evil wins', () => {
		const { ends: found, seats } = ends(cast, [remind(0, 'bluffer', 'Claimed'), execute(0)]);
		expect(found).toMatchObject([
			{ rule: 'executed-with-token', winner: 'evil', characterId: 'bluffer', seats: [seats[0]] }
		]);
	});

	it('killed at night with the reminder, the game goes on', () => {
		expect(ends(cast, [remind(0, 'bluffer', 'Claimed'), dead(0)]).ends).toEqual([]);
	});
});

describe('The Posse', () => {
	const cast = ['cardcounter', 'theposse', 'theposse', 'pianoplayer', 'theposse', 'theposse'];

	it('two good players alive: nothing yet', () => {
		expect(ends(cast).ends).toEqual([]);
	});

	it('one good player left: offers evil the win', () => {
		const { ends: found, seats } = ends(cast, [dead(3)]);
		expect(found).toMatchObject([
			{ rule: 'alignment-alive', winner: 'evil', characterId: 'theposse', seats: [seats[0]] }
		]);
		expect(suggestedWinner(found)).toBe('evil');
	});

	it('a good Traveller does not count as a good player left', () => {
		expect(ends([...cast, 'panhandler'], [dead(3)]).ends).toMatchObject([
			{ rule: 'alignment-alive' }
		]);
	});

	it('a living seat with no character yet: unknown, so nothing yet', () => {
		expect(ends(cast, [dead(3), { type: 'AddSeat' }]).ends).toEqual([]);
	});
});

describe('Star Witness', () => {
	const cast = ['starwitness', 'cardcounter', 'apothecary', 'outlaw', 'pianoplayer'];
	const guess =
		(...pairs: [number, string][]) =>
		(s: string[]): Command => ({
			type: 'DayNote',
			characterId: 'starwitness',
			seatId: s[0],
			text: '',
			guesses: pairs.map(([i, characterId]) => ({ seatId: s[i], characterId }))
		});

	it('naming the Demon and Minion by type, good wins', () => {
		const { ends: found } = ends(cast, [guess([3, 'liarking'], [2, 'peepingtom'])]);
		expect(found).toMatchObject([{ rule: 'guesses-evil-team', winner: 'good' }]);
	});

	it('the Demon guessed as a Minion, nothing happens', () => {
		expect(ends(cast, [guess([3, 'peepingtom'], [2, 'outlaw'])]).ends).toEqual([]);
	});

	it('a good player named too, nothing happens', () => {
		expect(ends(cast, [guess([3, 'outlaw'], [2, 'peepingtom'], [1, 'peepingtom'])]).ends).toEqual(
			[]
		);
	});

	it('a Minion left out, nothing happens', () => {
		expect(ends(cast, [guess([3, 'outlaw'])]).ends).toEqual([]);
	});
});

describe('suggestedWinner', () => {
	it('is undefined when the ends disagree', () => {
		const cast = ['barkeep', 'folkhero', 'pianoplayer', 'deputy', 'apothecary', 'outlaw'];
		const e = ends(cast, [execute(1), dead(5, 'gunfighter')]).ends;
		expect(e.map((x) => x.winner)).toEqual(['good', 'evil']);
		expect(suggestedWinner(e)).toBeUndefined();
		expect(suggestedWinner([])).toBeUndefined();
	});
});

describe('promptable', () => {
	it('leaves out ends that may not end the game', () => {
		const cast = ['barkeep', 'folkhero', 'pianoplayer', 'deputy', 'silentpartner', 'outlaw'];
		const held = ends(cast, [newDay, execute(5)]).ends;
		expect(promptable(held)).toEqual([]);
		const both = ends(cast, [newDay, execute(5), dead(1, 'execution')]).ends;
		expect(promptable(both).map((e) => e.rule)).toEqual(['executed-loses']);
	});
});

describe('custom characters', () => {
	function custom(raw: Record<string, unknown>, cast: string[], ...steps: Step[]) {
		const issues = new Issues();
		const character = parseCharacter(raw, '[0]', issues, { scriptFields: true });
		expect(issues.list).toEqual([]);
		const all = new Map([...characters, [character!.id, character!]]);
		const created = newGame(cast.length, { ctx: testContext({ characters: all }) });
		const { ctx, seats } = created;
		const session = run(
			created.session,
			ctx,
			...cast.map((characterId, i): Command => ({
				type: 'AssignCharacter',
				seatId: seats[i],
				characterId
			})),
			...steps.map((step) => (typeof step === 'function' ? step(seats) : step))
		);
		return { game: session.game, seats, all };
	}

	// A homebrew Outsider whose execution loses the game for its team, as the Folk Hero's does
	// (Folk Hero).
	it('end the game through their rules block', () => {
		const martyr = {
			id: 'martyr',
			name: 'Martyr',
			team: 'outsider',
			ability: 'Your team loses when you are executed.',
			rules: { gameEnd: { ends: [{ kind: 'executed-loses' }] } }
		};
		const { game, seats, all } = custom(
			martyr,
			['martyr', 'cardcounter', 'pianoplayer', 'outlaw'],
			execute(0)
		);
		expect(gameEnds(game, all)).toMatchObject([
			{ rule: 'executed-loses', characterId: 'martyr', winner: 'evil', seats: [seats[0]] }
		]);
	});

	// The building block (M60): a homebrew whose execution wins for its own team, the Folk Hero's
	// event with the other winner.
	it('end the game through a condition of their own', () => {
		const agitator = {
			id: 'zealotx',
			name: 'Agitator',
			team: 'townsfolk',
			ability: 'If you die by execution, your team wins.',
			rules: {
				gameEnd: { ends: [{ kind: 'condition', event: 'executed', subject: 'self', wins: 'own' }] }
			}
		};
		const { game, seats, all } = custom(
			agitator,
			['zealotx', 'cardcounter', 'pianoplayer', 'outlaw'],
			execute(0)
		);
		expect(gameEnds(game, all)).toMatchObject([
			{ rule: 'condition', characterId: 'zealotx', winner: 'good', seats: [seats[0]] }
		]);
	});

	// A day ending with exactly 4 alive wins it for evil while its player lives, the Saloon Owner's
	// dusk with the Liar King's winner.
	it('end the game at dusk through a condition of their own', () => {
		const sundial = {
			id: 'sundial',
			name: 'Sundial',
			team: 'minion',
			ability: 'If 4 players are alive at dusk, evil wins.',
			rules: {
				gameEnd: {
					ends: [
						{ kind: 'condition', event: 'dusk', whileAlive: true, aliveTotal: 4, winner: 'evil' }
					]
				}
			}
		};
		const cast = ['sundial', 'cardcounter', 'pianoplayer', 'outlaw', 'deputy'];
		const { game, all } = custom(sundial, cast, newDay, dead(4));
		expect(gameEnds(game, all, { dayEnded: true })).toMatchObject([
			{ rule: 'condition', characterId: 'sundial', winner: 'evil', day: 1 }
		]);
		expect(gameEnds(game, all)).toEqual([]);
	});

	// A homebrew Minion that counts by character type (M78), as The Posse counts by alignment
	// (The Posse): two Outsiders executed win it for evil.
	it('end the game on a count of a character type', () => {
		const hangman = {
			id: 'hangman',
			name: 'Hangman',
			team: 'minion',
			ability: 'If 2 Outsiders are executed, evil wins.',
			rules: {
				gameEnd: {
					ends: [
						{
							kind: 'condition',
							event: 'always',
							types: ['outsider'],
							executions: 2,
							winner: 'evil'
						}
					]
				}
			}
		};
		const cast = ['hangman', 'hiredhand', 'folkhero', 'outlaw', 'cardcounter'];
		const one = custom(hangman, cast, execute(1));
		expect(gameEnds(one.game, one.all).filter((e) => e.characterId === 'hangman')).toEqual([]);
		// An Outsider and a Townsfolk executed: not yet.
		const mixed = custom(hangman, cast, execute(1), newDay, execute(4));
		expect(gameEnds(mixed.game, mixed.all).filter((e) => e.characterId === 'hangman')).toEqual([]);
		const two = custom(
			hangman,
			['hangman', 'hiredhand', 'loner', 'outlaw', 'cardcounter'],
			execute(1),
			newDay,
			execute(2)
		);
		expect(gameEnds(two.game, two.all)).toContainEqual(
			expect.objectContaining({
				rule: 'condition',
				characterId: 'hangman',
				winner: 'evil',
				seats: [two.seats[1], two.seats[2]]
			})
		);
	});

	// A homebrew Townsfolk built from the Bungler's event with its own outcome (M78): choosing
	// the Demon wins it for their team.
	it('end the game on an ability used, with an outcome of their own', () => {
		const hunter = {
			id: 'hunter',
			name: 'Hunter',
			team: 'townsfolk',
			ability: 'Once per game, publicly choose a player: if they are the Demon, good wins.',
			rules: {
				gameEnd: { ends: [{ kind: 'condition', event: 'ability-used', on: 'demon', wins: 'own' }] }
			}
		};
		const cast = ['hunter', 'cardcounter', 'pianoplayer', 'outlaw'];
		const use =
			(on: number) =>
			(s: string[]): Command => ({
				type: 'UseAbility',
				seatId: s[0],
				characterId: 'hunter',
				on: s[on]
			});
		const miss = custom(hunter, cast, use(1));
		expect(gameEnds(miss.game, miss.all)).toEqual([]);
		const { game, seats, all } = custom(hunter, cast, use(3));
		expect(gameEnds(game, all)).toMatchObject([
			{ rule: 'condition', characterId: 'hunter', winner: 'good', seats: [seats[3], seats[0]] }
		]);
	});

	// A homebrew Minion built from the Rival's hold (M78) with no twin: while it lives, good
	// can't win.
	it('keep the game going through a hold of their own', () => {
		const anchor = {
			id: 'anchor',
			name: 'Anchor',
			team: 'minion',
			ability: 'While you live, good cannot win.',
			rules: { gameEnd: { holds: [{ kind: 'condition', then: 'blocks-good', whileAlive: true }] } }
		};
		const { game, seats, all } = custom(
			anchor,
			['anchor', 'cardcounter', 'pianoplayer', 'outlaw'],
			execute(3)
		);
		expect(gameEnds(game, all)).toMatchObject([
			{
				rule: 'demon-dead',
				holds: [{ rule: 'marked-alive', characterId: 'anchor', seats: [seats[0]] }]
			}
		]);
	});

	it('read the official kinds as presets of a condition, and check a condition', () => {
		const issues = new Issues();
		const saloonowner = parseCharacter(
			{
				id: 'mayorx',
				name: 'Saloon Owner X',
				team: 'townsfolk',
				ability: 'x',
				rules: { gameEnd: { ends: [{ kind: 'alive-at-dusk', alive: 3 }] } }
			},
			'[0]',
			issues,
			{ scriptFields: true }
		);
		expect(saloonowner?.rules?.gameEnd?.ends?.[0]).toMatchObject({
			kind: 'condition',
			preset: 'alive-at-dusk',
			event: 'dusk',
			whileAlive: true,
			noExecution: true,
			aliveTotal: 3,
			wins: 'own'
		});
		parseCharacter(
			{
				id: 'broken',
				name: 'Broken',
				team: 'townsfolk',
				ability: 'x',
				rules: { gameEnd: { ends: [{ kind: 'condition', event: 'dusk', wins: 'opposing' }] } }
			},
			'[0]',
			issues,
			{ scriptFields: true }
		);
		expect(issues.list).toEqual([
			'[0].rules.gameEnd.ends[0].wins: `opposing` is about who was executed'
		]);
		const counts = new Issues();
		parseCharacter(
			{
				id: 'vague',
				name: 'Vague',
				team: 'minion',
				ability: 'x',
				rules: {
					gameEnd: {
						ends: [{ kind: 'condition', event: 'always', aliveAtMost: 0, winner: 'evil' }]
					}
				}
			},
			'[0]',
			counts,
			{ scriptFields: true }
		);
		expect(counts.list).toEqual([
			'[0].rules.gameEnd.ends[0]: a count needs who it counts: `alignment` or `types`'
		]);
	});

	// A homebrew Townsfolk that turns the result round, as the Jinxed Coin does
	// (Jinxed Coin).
	it('invert the winner through their rules block', () => {
		const contrarian = {
			id: 'contrarian',
			name: 'Contrarian',
			team: 'townsfolk',
			ability: 'Whoever wins, loses.',
			rules: { gameEnd: { invertWinner: true } }
		};
		const { game, seats, all } = custom(
			contrarian,
			['contrarian', 'cardcounter', 'pianoplayer', 'outlaw'],
			execute(3)
		);
		expect(gameEnds(game, all)).toMatchObject([
			{
				rule: 'demon-dead',
				winner: 'evil',
				flippedBy: { characterId: 'contrarian', seatId: seats[0] }
			}
		]);
	});

	// A homebrew Demon whose token makes its carrier the Demon, as Baby in the Basket's babysitter is
	// (Baby in the Basket).
	it('count a player carrying their Demon token as the Demon', () => {
		const cradle = {
			id: 'cradle',
			name: 'Cradle',
			team: 'demon',
			ability: 'Each night, a Minion holds the Cradle and is the Demon.',
			reminders: ['Holds The Cradle'],
			rules: { carrierIsDemon: 'Holds The Cradle' }
		};
		const cast = ['cardcounter', 'pianoplayer', 'deputy', 'apothecary', 'bluffer'];
		const held = custom(cradle, cast, remind(4, 'cradle', 'Holds The Cradle'), execute(4));
		expect(gameEnds(held.game, held.all)).toMatchObject([{ rule: 'demon-dead', winner: 'good' }]);
		// Without the rules block's key, the token is just a reminder.
		const plain = custom(
			{ ...cradle, id: 'crib', rules: {} },
			cast,
			remind(4, 'crib', 'Holds The Cradle'),
			execute(4)
		);
		expect(gameEnds(plain.game, plain.all).map((e) => e.rule)).not.toContain('demon-dead');
	});
});
