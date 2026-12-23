import { describe, expect, it } from 'vitest';
import { committedCharacters, committedGameData } from '#lib/core/testing/committed-data.ts';
import { scenario } from '#lib/core/testing/scenario.ts';
import type { Night } from '#lib/core/model/overrides.ts';
import type { Game } from '#lib/core/model/types.ts';
import { boardNightSteps } from './board-steps.ts';
import type { NightStep } from './night-order.ts';
import { scriptNight } from './script-night.ts';

const data = committedGameData();
const characters = committedCharacters();
const SCRIPT = ['chef', 'empath', 'monk', 'ravenkeeper', 'butler', 'thief', 'poisoner', 'imp'];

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
		const { rows: list } = rows(['monk', 'imp', 'chef', 'chef', 'chef'], 'other');
		expect(brief(list)).toEqual([
			'dusk wakes',
			'poisoner notInPlay',
			'monk wakes',
			'imp wakes',
			'ravenkeeper notInPlay',
			'empath notInPlay',
			'butler notInPlay',
			'dawn wakes'
		]);
	});

	it('keeps every step of the game itself, in its own order', () => {
		// Two Empaths wake one by one, on steps of their own.
		const { steps, rows: list } = rows(['empath', 'empath', 'imp', 'chef', 'monk'], 'other');
		const own = list.filter((r) => r.state !== 'notInPlay').map((r) => r.step);
		expect(own).toEqual(steps);
		expect(brief(list)).not.toContain('empath notInPlay');
	});

	it('says who is dead, and who is in play but wakes for nothing tonight', () => {
		const asleep = (step: NightStep) => step.kind === 'marker' || step.character?.id === 'imp';
		const { rows: list } = rows(['monk', 'imp', 'empath', 'chef', 'chef'], 'other', asleep, (g) => {
			const monk = g.seating[0];
			return {
				...g,
				seats: { ...g.seats, [monk]: { ...g.seats[monk], dead: true } }
			} as Game;
		});
		expect(brief(list)).toContain('monk dead');
		expect(brief(list)).toContain('empath asleep');
		expect(brief(list)).toContain('imp wakes');
	});

	it('lists Minion info left out of a small game, though it is no one’s character', () => {
		const { rows: list } = rows(['monk', 'imp', 'empath', 'chef', 'poisoner'], 'first');
		expect(brief(list)).toContain('minioninfo asleep');
		expect(brief(list)).toContain('demoninfo asleep');
	});

	it('leaves out a Traveller who is not in play', () => {
		const { rows: list } = rows(['monk', 'imp', 'empath', 'chef', 'poisoner'], 'other');
		expect(list.some((r) => r.step.character?.id === 'thief')).toBe(false);
	});
});
