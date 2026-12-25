import { describe, expect, it } from 'vitest';
import { testGameCharacters, testGameData } from '#lib/core/testing/game-data.ts';
import { scenario } from '#lib/core/testing/scenario.ts';
import type { Night } from '#lib/core/model/overrides.ts';
import type { Game } from '#lib/core/model/types.ts';
import { boardNightSteps } from './board-steps.ts';
import type { NightStep } from './night-order.ts';
import { scriptNight } from './script-night.ts';

const data = testGameData();
const characters = testGameCharacters();
const SCRIPT = [
	'cardcounter',
	'pianoplayer',
	'deputy',
	'telegraphoperator',
	'hiredhand',
	'votesnatcher',
	'apothecary',
	'outlaw'
];

function rows(
	inPlay: string[],
	night: Night,
	wakes: (step: NightStep) => boolean = () => true,
	change: (game: Game) => Game = (game) => game
) {
	const s = scenario(inPlay);
	const game = change({
		...s.game,
		script: { entries: SCRIPT.map((id) => ({ kind: 'official' as const, id })) }
	});
	const steps = boardNightSteps(game, characters, night, data);
	return { game, steps, rows: scriptNight(game, characters, night, data, steps, wakes) };
}

const brief = (list: ReturnType<typeof rows>['rows']) =>
	list.map(({ step, state }) => `${step.id} ${state}`);

describe('scriptNight', () => {
	it('puts the rest of the script in its place among the steps in play', () => {
		const { rows: list } = rows(
			['deputy', 'outlaw', 'cardcounter', 'cardcounter', 'cardcounter'],
			'other'
		);
		expect(brief(list)).toEqual([
			'dusk wakes',
			'apothecary notInPlay',
			'deputy wakes',
			'outlaw wakes',
			'telegraphoperator notInPlay',
			'pianoplayer notInPlay',
			'hiredhand notInPlay',
			'dawn wakes'
		]);
	});

	it('keeps every step of the game itself, in its own order', () => {
		// Two Empaths wake one by one, on steps of their own.
		const { steps, rows: list } = rows(
			['pianoplayer', 'pianoplayer', 'outlaw', 'cardcounter', 'deputy'],
			'other'
		);
		const own = list.filter((r) => r.state !== 'notInPlay').map((r) => r.step);
		expect(own).toEqual(steps);
		expect(brief(list)).not.toContain('pianoplayer notInPlay');
	});

	it('says who is dead, and who is in play but wakes for nothing tonight', () => {
		const asleep = (step: NightStep) => step.kind === 'marker' || step.character?.id === 'outlaw';
		const { rows: list } = rows(
			['deputy', 'outlaw', 'pianoplayer', 'cardcounter', 'cardcounter'],
			'other',
			asleep,
			(g) => {
				const deputy = g.seating[0];
				return {
					...g,
					seats: { ...g.seats, [deputy]: { ...g.seats[deputy], dead: true } }
				} as Game;
			}
		);
		expect(brief(list)).toContain('deputy dead');
		expect(brief(list)).toContain('pianoplayer asleep');
		expect(brief(list)).toContain('outlaw wakes');
	});

	it('lists Minion info left out of a small game, though it is no one’s character', () => {
		const { rows: list } = rows(
			['deputy', 'outlaw', 'pianoplayer', 'cardcounter', 'apothecary'],
			'first'
		);
		expect(brief(list)).toContain('minioninfo asleep');
		expect(brief(list)).toContain('demoninfo asleep');
	});

	it('leaves out a Traveller who is not in play', () => {
		const { rows: list } = rows(
			['deputy', 'outlaw', 'pianoplayer', 'cardcounter', 'apothecary'],
			'other'
		);
		expect(list.some((r) => r.step.character?.id === 'votesnatcher')).toBe(false);
	});
});
