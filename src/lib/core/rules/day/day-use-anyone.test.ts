/**
 * `dayUse.anyone`, `who: 'ally'` and `minAlive` (M15d): a Fabled's day ability any living
 * player may use once per game (the Street Prophet, Street Prophet).
 */
import { describe, expect, it } from 'vitest';
import { parseCharacterRules } from '#lib/core/data/character-rules.ts';
import { Issues } from '#lib/core/data/validate.ts';
import { decide, type Command } from '#lib/core/engine/index.ts';
import { scenario, type Scenario } from '#lib/core/testing/scenario.ts';
import {
	dayUseCandidates,
	dayUseDeath,
	dayUseOpen,
	dayUseUsers,
	isDayUseAlly
} from './day-claims.ts';

const cast = () =>
	scenario(['deputy', 'barkeep', 'apothecary', 'railroadtycoon', 'outlaw', 'cardcounter']).rule(
		'streetprophet'
	);

/** Logs `by` using the Street Prophet and the Storyteller killing `dies` by it. */
function doom(s: Scenario, by: string, dies: string): Scenario {
	return s
		.do({ type: 'UseAbility', seatId: s.seat(by), characterId: 'streetprophet', on: s.seat(dies) })
		.dies(dies, 'streetprophet');
}

/** The warning codes `command` gets. */
function warnings(s: Scenario, command: Command): string[] {
	const d = decide(s.game, command, s.ctx);
	return d.ok ? d.warnings.map((w) => w.code) : [`refused:${d.error.code}`];
}

describe('day use by anyone (Street Prophet)', () => {
	it('lets every living player use it while 4 or more live', () => {
		const s = cast();
		expect(dayUseCandidates(s.game, 'streetprophet', s.characters)).toEqual(s.seats);
	});

	it('logs the use without a seat-character warning, and kills by the Street Prophet', () => {
		const s = cast();
		const use: Command = {
			type: 'UseAbility',
			seatId: s.seat('deputy'),
			characterId: 'streetprophet',
			on: s.seat('barkeep')
		};
		expect(warnings(s, use)).toEqual([]);
		expect(dayUseDeath(s.game, 'streetprophet', s.seat('barkeep'), s.characters)).toBe('dies');
		const after = doom(s, 'deputy', 'barkeep');
		expect(after.game.seats[after.seat('barkeep')]).toMatchObject({
			dead: true,
			deathCause: 'streetprophet'
		});
		expect(dayUseUsers(after.game, 'streetprophet')).toEqual([after.seat('deputy')]);
	});

	it('is once per game for each player, across days', () => {
		const s = doom(cast(), 'deputy', 'barkeep').newDay();
		expect(dayUseCandidates(s.game, 'streetprophet', s.characters)).not.toContain(s.seat('deputy'));
		const again: Command = {
			type: 'UseAbility',
			seatId: s.seat('deputy'),
			characterId: 'streetprophet',
			on: s.seat('cardcounter')
		};
		expect(warnings(s, again)).toEqual(['already-used']);
	});

	it('warns when the player picked is not a living ally, or the user is dead', () => {
		const s = cast();
		expect(isDayUseAlly(s.game, s.seat('deputy'), s.seat('outlaw'))).toBe(false);
		expect(isDayUseAlly(s.game, s.seat('deputy'), s.seat('deputy'))).toBe(true);
		expect(
			warnings(s, {
				type: 'UseAbility',
				seatId: s.seat('deputy'),
				characterId: 'streetprophet',
				on: s.seat('outlaw')
			})
		).toEqual(['not-ally']);
		const dead = s.dies('cardcounter');
		expect(
			warnings(dead, {
				type: 'UseAbility',
				seatId: dead.seat('cardcounter'),
				characterId: 'streetprophet'
			})
		).toEqual(['already-dead']);
	});

	it('closes once only 3 players live', () => {
		const s = cast().dies('cardcounter').dies('railroadtycoon');
		expect(dayUseOpen(s.game, 'streetprophet', s.characters)).toBe(true);
		const three = s.dies('barkeep');
		expect(dayUseOpen(three.game, 'streetprophet', three.characters)).toBe(false);
		expect(dayUseCandidates(three.game, 'streetprophet', three.characters)).toEqual([]);
		expect(
			warnings(three, {
				type: 'UseAbility',
				seatId: three.seat('deputy'),
				characterId: 'streetprophet'
			})
		).toEqual(['too-few-alive']);
	});

	it('reads anyone and minAlive', () => {
		const issues = new Issues();
		const rules = parseCharacterRules(
			{ dayUse: { who: 'ally', kills: true, anyone: true, minAlive: 4 } },
			'x',
			issues,
			[]
		);
		expect(issues.list).toEqual([]);
		expect(rules?.dayUse).toEqual({ who: 'ally', kills: true, anyone: true, minAlive: 4 });
		const bad = new Issues();
		parseCharacterRules({ dayUse: { who: 'ally', anyone: false, minAlive: 0 } }, 'x', bad, []);
		expect(bad.list.length).toBe(2);
	});
});

describe('Street Prophet wiki examples, worked by the engine (M15d)', () => {
	// The ability test file holds the verbatim examples; these check what the app records.
	it('Example 1: a good use kills a good player, an evil use an evil one', () => {
		const s = scenario([
			'deputy',
			'barkeep',
			'apothecary',
			'railroadtycoon',
			'outlaw',
			'cardcounter'
		]).rule('streetprophet');
		const after = doom(doom(s, 'deputy', 'barkeep'), 'apothecary', 'railroadtycoon');
		expect(dayUseUsers(after.game, 'streetprophet')).toEqual([
			after.seat('deputy'),
			after.seat('apothecary')
		]);
		expect(after.game.seats[after.seat('railroadtycoon')].deathCause).toBe('streetprophet');
		expect(dayUseCandidates(after.game, 'streetprophet', after.characters)).toEqual([
			after.seat('outlaw'),
			after.seat('cardcounter')
		]);
	});
});
