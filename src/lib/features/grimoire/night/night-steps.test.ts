import { describe, expect, it } from 'vitest';
import { toScript } from '#lib/core/data/index.ts';
import { createGame, dispatch, type Command, type EngineContext } from '#lib/core/engine/index.ts';
import { characterLookup, type DeathCause, type Game } from '#lib/core/model/index.ts';
import { testGameData, testGameRules, testGameScript } from '#lib/core/testing/game-data.ts';
import { type NightStep } from '#lib/core/rules/night/night-order.ts';
import { specialRuleById } from '#lib/core/testing/special-rules/index.ts';
import { countedPlace, givesNumber, isBookend, nightProgress, stepName } from './night-steps.ts';
import {
	boardNightSteps,
	ruleNightSteps,
	stepHolders,
	stepWakes
} from '#lib/core/rules/night/board-steps.ts';
import { scenario } from '#lib/core/testing/scenario.ts';

const data = testGameData();
const script = toScript(testGameScript('first-round'));
const characters = characterLookup(data, script);
let n = 0;
const ctx: EngineContext = { characters, newId: () => `id${++n}`, now: () => 0, random: () => 0 };

function game(assign: string[], ...more: ((seats: string[]) => Command)[]): Game {
	let session = createGame({ type: 'CreateGame', script, playerCount: 7 }, ctx);
	if (!session.ok) throw new Error();
	const seats = session.session.game.seating;
	const commands = [
		...assign.map((characterId, i): Command => ({
			type: 'AssignCharacter',
			seatId: seats[i],
			characterId
		})),
		...more.map((f) => f(seats))
	];
	for (const command of commands) {
		if (!session.ok) throw new Error();
		session = dispatch(session.session, command, ctx);
	}
	if (!session.ok) throw new Error();
	return session.session.game;
}

const marker = (id: string) => ({ id, kind: 'marker' }) as unknown as NightStep;

const COUNCIL_OF_THE_DEAD = specialRuleById('council-of-the-dead')!;

describe('stepHolders', () => {
	// Setup : the Minions wake together and learn who
	// the Demon is, then the Demon wakes.
	it('marks every Minion for Minion info and the Demon for Demon info', () => {
		const g = game(['apothecary', 'outlaw', 'peepingtom', 'pianoplayer']);
		expect(stepHolders(g, marker('minioninfo'), characters)).toEqual([g.seating[0], g.seating[2]]);
		expect(stepHolders(g, marker('demoninfo'), characters)).toEqual([g.seating[1]]);
		expect(stepHolders(g, marker('dusk'), characters)).toEqual([]);
	});
});

describe('isBookend', () => {
	it('is Dusk and Dawn alone, which the checklist and the count leave out', () => {
		expect(
			['dusk', 'dawn', 'minioninfo', 'demoninfo'].filter((id) => isBookend(marker(id)))
		).toEqual(['dusk', 'dawn']);
	});
});

describe('boardNightSteps', () => {
	// Dusk opens every night (Trevor, 2026-10-16;
	// Night Order), a Traveller's alignment step after it.
	// Dawn closes every night (Trevor, 2026-10-20), before TPI's after-Dawn announcements.
	it('starts with Dusk and ends with Dawn, on the first and other nights', () => {
		const g = game(['apothecary', 'outlaw', 'pianoplayer', 'votesnatcher']);
		for (const night of ['first', 'other'] as const) {
			const steps = boardNightSteps(g, characters, night, data).filter((s) => !s.afterDawn);
			expect(steps[0].id).toBe('dusk');
			expect(steps.at(-1)?.id).toBe('dawn');
			expect(steps.map((s) => s.id)).toContain('traveller-alignment');
		}
	});
});

describe('givesNumber', () => {
	// Piano Player : learns a number each night.
	// Barkeep : learns a player and a character, no number.
	it('is the steps whose night text gives a finger signal', () => {
		const steps = boardNightSteps(
			game(['pianoplayer', 'cardcounter', 'barkeep', 'outlaw']),
			characters,
			'first',
			data
		);
		const ids = steps.filter(givesNumber).map((s) => s.id);
		expect(ids).toContain('pianoplayer');
		expect(ids).toContain('cardcounter');
		expect(ids).not.toContain('barkeep');
		expect(ids).not.toContain('dusk');
	});
});

describe('character change steps', () => {
	// Outlaw : the Minion who becomes the Outlaw is woken and
	// shown the Outlaw token.
	it('wakes the new Outlaw before Dawn on other nights, marking that player', () => {
		const g = game(['apothecary', 'outlaw', 'pianoplayer']);
		const changes = [{ seatId: g.seating[0], characterId: 'outlaw' }];
		const other = boardNightSteps(g, characters, 'other', data, { changes });
		const step = other.find((s) => s.changed);
		expect(step?.id).toBe(`changed@${g.seating[0]}`);
		expect(other.filter((s) => !s.afterDawn).at(-2)).toBe(step);
		expect(stepHolders(g, step!, characters)).toEqual([g.seating[0]]);
		const first = boardNightSteps(g, characters, 'first', data, { changes });
		expect(first.some((s) => s.changed)).toBe(false);
	});

	it("adds no wake when the step of the ability that made the change shows YOU ARE (the Outlaw's star pass)", () => {
		const g = game(['apothecary', 'outlaw', 'pianoplayer']);
		const changes = [{ seatId: g.seating[0], characterId: 'outlaw', by: 'outlaw' }];
		const other = boardNightSteps(g, characters, 'other', data, { changes });
		expect(other.some((s) => s.changed)).toBe(false);
	});

	it('wakes the player right after the step of the ability that made the change', () => {
		const g = game(['apothecary', 'outlaw', 'pianoplayer']);
		const changes = [{ seatId: g.seating[2], characterId: 'outlaw', by: 'apothecary' }];
		const other = boardNightSteps(g, characters, 'other', data, { changes });
		const at = other.findIndex((s) => s.changed);
		expect(other[at - 1]?.character?.id).toBe('apothecary');
	});
});

// https://beardytas.com/garden-of-djinn/council-of-the-dead/: night 4 starts with the dead.
describe('ruleNightSteps', () => {
	// Council of the Dead as a rule source (M61e): its rules block wakes the dead on night 4.
	const council = {
		id: COUNCIL_OF_THE_DEAD.id,
		name: COUNCIL_OF_THE_DEAD.name,
		text: COUNCIL_OF_THE_DEAD.setup.text,
		rules: COUNCIL_OF_THE_DEAD.rules!
	};
	it('adds Council of the Dead on night 4 only, headed by the rule', () => {
		expect(ruleNightSteps([council], 3)).toEqual([]);
		expect(ruleNightSteps([council], 4)).toMatchObject([
			{
				kind: 'custom',
				title: 'Council of the Dead',
				reminder: COUNCIL_OF_THE_DEAD.setup.text?.join(' '),
				afterDawn: false
			}
		]);
	});
});

describe('stepWakes', () => {
	const kill =
		(i: number) =>
		(seats: string[]): Command => ({ type: 'SetDead', seatId: seats[i], dead: true });
	const hasAbility =
		(i: number) =>
		(seats: string[]): Command => ({
			type: 'AddReminder',
			seatId: seats[i],
			reminder: { characterId: 'bonerancher', label: 'Has Ability' }
		});
	const step = (g: Game, id: string) =>
		boardNightSteps(g, characters, 'other', data).find((s) => s.id === id)!;
	const none = { diedTonight: new Set<string>() };

	// Bone Rancher : a Minion the Bone Rancher kills keeps
	// their ability, so a dead Apothecary still wakes to poison.
	it('wakes a dead Minion marked Has Ability by the Bone Rancher', () => {
		const dead = game(['apothecary', 'bonerancher', 'pianoplayer'], kill(0));
		expect(stepWakes(dead, step(dead, 'apothecary'), characters, none)).toBe(false);
		const kept = game(['apothecary', 'bonerancher', 'pianoplayer'], kill(0), hasAbility(0));
		expect(stepWakes(kept, step(kept, 'apothecary'), characters, none)).toBe(true);
	});

	// Bone Rancher : only Minions keep their ability; any
	// other dead player is dead as usual.
	it('leaves a dead non-Minion asleep even with the token', () => {
		const g = game(['apothecary', 'bonerancher', 'deputy'], kill(2), hasAbility(2));
		expect(stepWakes(g, step(g, 'deputy'), characters, none)).toBe(false);
	});
});

/**
 * One case per character with an `onDeath` rule, built from that rule alone, so a new
 * character (or a custom one) with the trait is tested as soon as its rules file has it.
 * Basis: Abilities (a dead player has no ability unless
 * their ability says it works on their death), and each character's own page for when.
 */
describe('stepWakes for every character set off by its death', () => {
	const triggered = [...testGameRules()].flatMap(([id, rules]) =>
		rules.onDeath && data.nightSheet.otherNight.includes(id) ? [[id, rules.onDeath] as const] : []
	);
	const die =
		(cause: DeathCause) =>
		(seats: string[]): Command => ({ type: 'SetDead', seatId: seats[0], dead: true, cause });
	// After the first night: on the first night a step such as the Fog Bank's is its own.
	const day = (): Command => ({ type: 'NewDay' });
	const wakesAfter = (id: string, cause: DeathCause) => {
		const g = game([id, 'outlaw', 'apothecary'], day, die(cause));
		const step = boardNightSteps(g, characters, 'other', data).find((s) => s.id === id)!;
		return stepWakes(g, step, characters, { diedTonight: new Set([g.seating[0]]) });
	};

	it('covers the characters whose night step needs it', () => {
		expect(triggered.map(([id]) => id)).toEqual(
			expect.arrayContaining([
				'telegraphoperator',
				'retiredranger',
				'homesteader',
				'tailor',
				'fogbank'
			])
		);
	});

	for (const [id, trigger] of triggered) {
		it(`${id}: wakes after the Demon's kill`, () => {
			expect(wakesAfter(id, 'outlaw')).toBe(trigger.by !== 'other');
		});
		it(`${id}: ${trigger.night ? 'stays asleep' : 'wakes'} after an execution`, () => {
			expect(wakesAfter(id, 'execution')).toBe(!trigger.night && trigger.by === 'any');
		});
		it(`${id}: ${trigger.by === 'demon' ? 'stays asleep' : 'wakes'} after another kill`, () => {
			expect(wakesAfter(id, 'apothecary')).toBe(trigger.by !== 'demon');
		});
		it(`${id}: stays asleep while its player lives`, () => {
			const g = game([id, 'outlaw', 'apothecary'], day);
			const step = boardNightSteps(g, characters, 'other', data).find((s) => s.id === id)!;
			expect(stepWakes(g, step, characters, { diedTonight: new Set() })).toBe(false);
		});
		it(`${id}: wakes when the cause was not recorded`, () => {
			const g = game([id, 'outlaw'], day, (seats) => ({
				type: 'SetDead',
				seatId: seats[0],
				dead: true
			}));
			const step = boardNightSteps(g, characters, 'other', data).find((s) => s.id === id)!;
			expect(stepWakes(g, step, characters, { diedTonight: new Set([g.seating[0]]) })).toBe(true);
		});
	}
});

// Doomsday Train#Related_Jinxes : with a jinx partner in play
// the character's step may come while its player lives, so it stays (warn, never lock).
describe('stepWakes for a character set off by its death, with a jinx partner in play', () => {
	it('keeps the living Retired Ranger’s step with the Doomsday Train in play', () => {
		const g = game(['retiredranger', 'doomsdaytrain', 'apothecary'], () => ({ type: 'NewDay' }));
		const step = boardNightSteps(g, characters, 'other', data).find(
			(s) => s.id === 'retiredranger'
		)!;
		expect(stepWakes(g, step, characters, { diedTonight: new Set() })).toBe(true);
	});
});

describe('stepWakes for players who live while marked dead', () => {
	const dead = (seats: string[]): Command => ({ type: 'SetDead', seatId: seats[0], dead: true });
	const stepOf = (g: Game, id: string) =>
		boardNightSteps(g, characters, 'other', data).find((s) => s.id === id)!;
	const none = { diedTonight: new Set<string>() };

	// Revenant : the first time it dies it lives but
	// registers as dead, and still wakes on nights after a day with no death.
	it('wakes the Revenant after its first death, until its Dead token marks the real one', () => {
		const first = game(['revenant', 'pianoplayer'], dead);
		expect(stepWakes(first, stepOf(first, 'revenant'), characters, none)).toBe(true);
		const real = game(['revenant', 'pianoplayer'], dead, (seats) => ({
			type: 'AddReminder',
			seatId: seats[0],
			reminder: { characterId: 'revenant', label: 'Dead' }
		}));
		expect(stepWakes(real, stepOf(real, 'revenant'), characters, none)).toBe(false);
	});

	// Fossil Hunter : the chosen dead player regains
	// their ability until dusk, so their step comes back.
	it('wakes a dead player the Fossil Hunter marked Has Ability', () => {
		const g = game(['apothecary', 'fossilhunter', 'pianoplayer'], dead, (seats) => ({
			type: 'AddReminder',
			seatId: seats[0],
			reminder: { characterId: 'fossilhunter', label: 'Has Ability' }
		}));
		expect(stepWakes(g, stepOf(g, 'apothecary'), characters, none)).toBe(true);
	});
});

// Two-Gun Devil : a player regurgitated tonight does not act
// at their own step when it came before the Two-Gun Devil's.
describe('stepWakes for a player revived tonight', () => {
	const revive = (seats: string[]): Command => ({ type: 'SetDead', seatId: seats[0], dead: false });
	const alive = (seats: string[]): Command => ({
		type: 'AddReminder',
		seatId: seats[0],
		reminder: { characterId: 'twogundevil', label: 'Alive' }
	});
	const g = game(['deputy', 'twogundevil', 'pianoplayer'], revive, alive);
	const steps = boardNightSteps(g, characters, 'other', data);
	const order = steps.map((s) => s.id);
	const deputy = steps.find((s) => s.id === 'deputy')!;

	it('skips their step before the reviving ability, but not without the revival', () => {
		const revived = new Set([g.seating[0]]);
		expect(stepWakes(g, deputy, characters, { diedTonight: new Set(), revived, order })).toBe(
			false
		);
		expect(stepWakes(g, deputy, characters, { diedTonight: new Set(), order })).toBe(true);
	});
});

// The Sceptic's fake evil team (M26, Sceptic): the
// Storyteller acts out the fake characters at night, and their seats are the ones woken.
describe('the fake evil team at night', () => {
	const sceptic = scenario([
		'sceptic',
		'cardcounter',
		'pianoplayer',
		'deputy',
		'barkeep',
		'bookkeeper',
		'coroner'
	])
		.do((at) => ({ type: 'SetPretend', seatId: at.seat('cardcounter'), characterId: 'outlaw' }))
		.do((at) => ({ type: 'SetPretend', seatId: at.seat('deputy'), characterId: 'apothecary' }));

	it('wakes each fake character, woken on its fake seat, named Fake', () => {
		const steps = boardNightSteps(sceptic.game, sceptic.characters, 'other', data);
		const outlaw = steps.find((s) => s.id === 'outlaw')!;
		expect(outlaw.pretend).toBe(true);
		expect(stepName(outlaw)).toBe('Fake Outlaw');
		expect(stepHolders(sceptic.game, outlaw, sceptic.characters)).toEqual([
			sceptic.seat('cardcounter')
		]);
		const apothecary = steps.find((s) => s.id === 'apothecary')!;
		expect(stepHolders(sceptic.game, apothecary, sceptic.characters)).toEqual([
			sceptic.seat('deputy')
		]);
		// In the night order: the Apothecary before the Deputy, the Deputy before the Outlaw.
		const ids = steps.map((s) => s.id);
		expect(ids.indexOf('apothecary')).toBeLessThan(ids.indexOf('deputy'));
		expect(ids.indexOf('deputy')).toBeLessThan(ids.indexOf('outlaw'));
	});

	it('leaves the first night’s markers as the real players make them', () => {
		const markers = (g: Game) =>
			boardNightSteps(g, sceptic.characters, 'first', data)
				.filter((s) => s.kind === 'marker')
				.map((s) => s.id);
		const ids = boardNightSteps(sceptic.game, sceptic.characters, 'first', data).map((s) => s.id);
		expect(ids).toContain('apothecary');
		const real = { ...sceptic.game, pretend: undefined };
		expect(markers(sceptic.game)).toEqual(markers(real));
	});

	it('wakes no fake character once the Sceptic is not in play', () => {
		const s = sceptic.do((at) => ({
			type: 'AssignCharacter',
			seatId: at.seat('sceptic'),
			characterId: 'saloonowner'
		}));
		const ids = boardNightSteps(s.game, s.characters, 'other', data).map((s) => s.id);
		expect(ids).not.toContain('outlaw');
	});
});

// Baby in the Basket: no seat holds Baby in the Basket, yet each night
// the Minions wake to choose its babysitter (M41).
describe('a never-dealt character in play', () => {
	const cast = [
		'apothecary',
		'blacklace',
		'cardcounter',
		'pianoplayer',
		'deputy',
		'sheriff',
		'saloonowner'
	];
	const ids = [...cast, 'babyinthebasket'];
	const s = scenario(cast, {
		script: { meta: { name: 'Babysitting' }, entries: ids.map((id) => ({ kind: 'official', id })) }
	});
	const steps = (night: 'first' | 'other') =>
		boardNightSteps(s.game, s.characters, night, data).map((step) => step.id);

	it('has its step each night, and leaves out the first night’s evil info', () => {
		expect(steps('first')).toContain('babyinthebasket');
		expect(steps('first')).not.toContain('minioninfo');
		expect(steps('other')).toContain('babyinthebasket');
	});
});

// Trevor (2026-11-04): "dawn should always be last". TPI's night sheet puts the Doomsday Train's
// announcement after Dawn; on the board it comes just before, still unnumbered.
describe('Dawn is the last night step', () => {
	it('puts the Doomsday Train’s announcement before Dawn on every night', () => {
		const g = game(['doomsdaytrain', 'apothecary', 'pianoplayer'], () => ({ type: 'NewDay' }));
		for (const night of ['first', 'other'] as const) {
			const steps = boardNightSteps(g, characters, night, data);
			expect(steps.at(-1)?.id).toBe('dawn');
			const doomsdaytrain = steps.findIndex((s) => s.id === 'doomsdaytrain');
			expect(doomsdaytrain).toBeGreaterThan(-1);
			expect(steps[doomsdaytrain].afterDawn).toBe(true);
		}
	});
});

// Quack : its death gives the Storyteller a
// Minion ability, so its step keeps coming, night after night, until that ability is chosen.
describe('stepWakes for a death that gives the Storyteller an ability', () => {
	it('wakes the Quack every night after its death until the Storyteller gains one', () => {
		const s = scenario(['quack', 'outlaw', 'deputy', 'pianoplayer', 'cardcounter'])
			.dies('quack', 'outlaw')
			.do({ type: 'NewDay' });
		const stepOf = (g: Game) =>
			boardNightSteps(g, s.characters, 'other', data).find((x) => x.id === 'quack')!;
		const earlier = { diedTonight: new Set<string>() };
		expect(stepWakes(s.game, stepOf(s.game), s.characters, earlier)).toBe(true);
		const given = s.do({
			type: 'SetStorytellerAbility',
			via: 'quack',
			characterId: 'apothecary'
		});
		expect(stepWakes(given.game, stepOf(given.game), s.characters, earlier)).toBe(false);
	});
});

describe('countedPlace', () => {
	// Trevor, 2026-11-18: "Dawn and dusk shouldn't count as night order steps".
	const steps = ['dusk', 'minioninfo', 'demoninfo', 'dawn'].map(marker);
	it('counts the steps between Dusk and Dawn', () => {
		expect(countedPlace(steps, steps[1])).toEqual({ place: 0, of: 2 });
		expect(countedPlace(steps, steps[2])).toEqual({ place: 1, of: 2 });
	});
	it('gives Dusk and Dawn no place', () => {
		expect(countedPlace(steps, steps[0]).place).toBe(-1);
		expect(countedPlace(steps, steps[3]).place).toBe(-1);
	});
});

describe('nightProgress', () => {
	// Trevor, 2026-11-19: "Bar should be at start and end on highest and lowest numbers".
	const steps = ['dusk', 'minioninfo', 'x', 'demoninfo', 'dawn'].map(marker);
	it('is empty on the first counted step and full on the last', () => {
		expect(nightProgress(steps, 1)).toBe(0);
		expect(nightProgress(steps, 2)).toBe(0.5);
		expect(nightProgress(steps, 3)).toBe(1);
	});
	it('has no fill on Dusk or Dawn, which have no bar', () => {
		// Trevor, 2026-11-19: "there should be no progress bar when on dusk or dawn".
		expect(nightProgress(steps, 0)).toBe(0);
		expect(nightProgress(steps, 4)).toBe(0);
	});
	it('is full with one counted step, and empty off the list', () => {
		const one = ['dusk', 'minioninfo', 'dawn'].map(marker);
		expect(nightProgress(one, 1)).toBe(1);
		expect(nightProgress(one, -1)).toBe(0);
	});
});
