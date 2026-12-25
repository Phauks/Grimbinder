/**
 * The Understudy's gained ability: once the Mad
 * Townsfolk dies and the Storyteller judges the Understudy was mad, the Understudy has that ability
 * and wakes when that Townsfolk would.
 */
import { describe, expect, it } from 'vitest';
import { parseCharacter } from '#lib/core/data/parse.ts';
import { Issues } from '#lib/core/data/validate.ts';
import type { Command } from '#lib/core/engine/index.ts';
import {
	castGame,
	castWith,
	type CastGame,
	testCharacters as characters
} from '#lib/core/model/fixtures.test-support.ts';
import { testGameData } from '#lib/core/testing/game-data.ts';
import { gainedAbilities, withGainedSteps } from './gained-abilities.ts';
import { withNightInfo } from '#lib/core/rules/night/info/steps.ts';
import { nightOrder } from '#lib/core/rules/night/night-order.ts';

const add =
	(i: number, label: string) =>
	(s: string[]): Command => ({
		type: 'AddReminder',
		seatId: s[i],
		reminder: { characterId: 'understudy', label }
	});
const kill =
	(i: number) =>
	(s: string[]): Command => ({ type: 'SetDead', seatId: s[i], dead: true, cause: 'execution' });

const cast = ['understudy', 'coroner', 'outlaw', 'apothecary', 'cardcounter', 'deputy'];

function otherNight(g: CastGame['game']) {
	const data = testGameData();
	const inPlay = g.seating.map((s) => data.byId.get(g.seats[s].characterId!)!);
	return withNightInfo(
		nightOrder({ night: 'other', sheet: data.nightSheet, inPlay, players: 7 }).steps,
		g,
		characters,
		'other'
	);
}

describe('Understudy', () => {
	it('gains nothing while the Mad player is alive', () => {
		const { game: g } = castGame(cast, add(1, 'Bluffing'));
		expect(gainedAbilities(g, characters)).toEqual([]);
		expect(otherNight(g).some((s) => s.gained)).toBe(false);
	});

	it('once the Mad player dies, the Storyteller decides at that character’s step', () => {
		const { game: g, seats } = castGame(cast, add(1, 'Bluffing'), kill(1));
		expect(gainedAbilities(g, characters)).toMatchObject([
			{ seatId: seats[0], characterId: 'coroner', status: 'if-mad', fromSeat: seats[1] }
		]);
		const steps = otherNight(g);
		const at = steps.findIndex((s) => s.id === 'coroner');
		const step = steps[at + 1];
		expect(step).toMatchObject({
			character: { id: 'understudy' },
			gained: { characterId: 'coroner', status: 'if-mad' },
			reminder: characters.get('coroner')!.otherNightReminder
		});
	});

	it('with Has Ability, the Understudy wakes as that character, with its worked-out answer', () => {
		const { game: g, seats } = castGame(cast, add(1, 'Has Ability'), kill(1), (s) => ({
			type: 'Execute',
			seatId: s[3]
		}));
		const step = otherNight(g).find((s) => s.gained)!;
		expect(step.gained).toMatchObject({ status: 'has-ability' });
		expect(step.gained?.firstNightText).toBeUndefined();
		// The Understudy, as the Coroner, learns today's executee (the Apothecary).
		expect(step.info).toMatchObject({
			kind: 'answer',
			answers: [{ seatId: seats[0], characterId: 'coroner', value: 'apothecary' }]
		});
	});

	it('a start-of-game ability gives its first-night info the night it is gained', () => {
		const { game: g } = castGame(cast, add(4, 'Has Ability'), kill(4));
		const step = otherNight(g).find((s) => s.gained)!;
		expect(step.reminder).toBe(characters.get('cardcounter')!.firstNightReminder);
		expect(step.gained).toMatchObject({ characterId: 'cardcounter', firstNightText: true });
		expect(step.info).toMatchObject({ kind: 'picker' });
	});

	it('a dead Understudy gains nothing', () => {
		const { game: g } = castGame(cast, add(1, 'Has Ability'), kill(1), kill(0));
		expect(gainedAbilities(g, characters)).toEqual([]);
	});
});

describe('custom characters', () => {
	it('gain an ability and wake as it through their gainedFrom rule', () => {
		const issues = new Issues();
		const magpie = parseCharacter(
			{
				id: 'magpie',
				name: 'Magpie',
				team: 'townsfolk',
				ability: 'When the marked player dies, you gain their ability.',
				reminders: ['Shiny', 'Stolen'],
				rules: { gainedFrom: { token: 'Stolen', pending: 'Shiny', wakes: true } }
			},
			'[0]',
			issues,
			{ strict: false, scriptFields: true }
		);
		expect(issues.list).toEqual([]);
		const all = new Map([...characters, [magpie!.id, magpie!]]);
		const steal =
			(label: string) =>
			(s: string[]): Command => ({
				type: 'AddReminder',
				seatId: s[1],
				reminder: { characterId: 'magpie', label }
			});
		const { game: g, seats } = castWith({ characters: all })(
			['magpie', 'coroner', 'outlaw', 'apothecary', 'cardcounter'],
			steal('Stolen'),
			kill(1)
		);
		expect(gainedAbilities(g, all)).toMatchObject([
			{ seatId: seats[0], via: 'magpie', characterId: 'coroner', status: 'has-ability' }
		]);
		// The built-in characters know nothing of it.
		expect(gainedAbilities(g, characters)).toEqual([]);
		const data = testGameData();
		const inPlay = ['coroner', 'outlaw', 'apothecary', 'cardcounter'].map((id) =>
			data.byId.get(id)!
		);
		const steps = withGainedSteps(
			nightOrder({ night: 'other', sheet: data.nightSheet, inPlay, players: 5 }).steps,
			g,
			all,
			'other'
		);
		const at = steps.findIndex((s) => s.id === 'coroner');
		expect(steps[at + 1]).toMatchObject({
			character: { id: 'magpie' },
			gained: { characterId: 'coroner' }
		});
	});
});
