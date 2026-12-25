/**
 * Setup alignment changes (M22): the Pathfinder's "[1 Townsfolk is evil]".
 *
 * Wiki: Pathfinder (How to Run: one Townsfolk token
 * is turned upside down at setup; Examples: a Drunk who thinks they are the Pathfinder
 * adds no evil Townsfolk).
 * Wiki: Glossary (Alignment: players know their own).
 * Wiki: Recruiter (Related Jinxes: a Pathfinder turned
 * into a Minion creates no evil Townsfolk).
 */
import { describe, expect, it } from 'vitest';
import type { Character } from '#lib/core/data/types.ts';
import { scenario } from '#lib/core/testing/scenario.ts';
import { nightOrder } from '#lib/core/rules/night/night-order.ts';
import { withNightInfo } from '#lib/core/rules/night/info/steps.ts';
import { testGameData } from '#lib/core/testing/game-data.ts';
import {
	pendingSetupAlignments,
	SETUP_ALIGNMENT_STEP,
	setupAlignmentTasks
} from './setup-alignment.ts';
import { modifierFromText } from './setup-modifiers.ts';

const CAST = ['pathfinder', 'cardcounter', 'pianoplayer', 'outlaw', 'apothecary'];

function firstNightSteps(s: ReturnType<typeof scenario>) {
	const data = testGameData();
	const inPlay = s.game.seating.flatMap((id) => {
		const c = s.characters.get(s.game.seats[id].characterId ?? '');
		return c ? [c] : [];
	});
	const { steps } = nightOrder({
		night: 'first',
		sheet: data.nightSheet,
		official: data.byId,
		inPlay,
		players: inPlay.length
	});
	return withNightInfo(steps, s.game, s.characters, 'first');
}

describe('Pathfinder: 1 Townsfolk is evil', () => {
	it('asks for one evil Townsfolk, any Townsfolk being a candidate', () => {
		const s = scenario(CAST);
		const [task] = setupAlignmentTasks(s.game, s.characters);
		expect(task).toMatchObject({
			characterId: 'pathfinder',
			type: 'townsfolk',
			alignment: 'evil',
			count: 1,
			seats: [],
			done: false
		});
		expect(task.candidates).toEqual([
			s.seat('pathfinder'),
			s.seat('cardcounter'),
			s.seat('pianoplayer')
		]);
		expect(pendingSetupAlignments(s.game, s.characters)).toHaveLength(1);
	});

	it('is done once a Townsfolk is evil', () => {
		const s = scenario(CAST).do((at) => ({
			type: 'SetAlignment',
			seatId: at.seat('cardcounter'),
			alignment: 'evil'
		}));
		const [task] = setupAlignmentTasks(s.game, s.characters);
		expect(task.done).toBe(true);
		expect(task.seats).toEqual([s.seat('cardcounter')]);
		expect(pendingSetupAlignments(s.game, s.characters)).toEqual([]);
	});

	it('asks nothing when the Pathfinder is really the Drunk', () => {
		const s = scenario(CAST).drunk('pathfinder');
		expect(setupAlignmentTasks(s.game, s.characters)).toEqual([]);
	});

	it('asks nothing once the Recruiter has made the Pathfinder a Minion', () => {
		const s = scenario(CAST).becomes('pathfinder', 'apothecary', 'evil');
		expect(setupAlignmentTasks(s.game, s.characters)).toEqual([]);
	});

	it('asks nothing without the Pathfinder', () => {
		const s = scenario(['cardcounter', 'pianoplayer', 'outlaw', 'apothecary', 'deputy']);
		expect(setupAlignmentTasks(s.game, s.characters)).toEqual([]);
	});

	it('wakes the evil Townsfolk right after Dusk on the first night', () => {
		const s = scenario(CAST).do((at) => ({
			type: 'SetAlignment',
			seatId: at.seat('pianoplayer'),
			alignment: 'evil'
		}));
		const steps = firstNightSteps(s);
		const at = steps.findIndex((step) => step.id === SETUP_ALIGNMENT_STEP);
		expect(steps[at - 1]?.id).toBe('dusk');
		expect(steps[at].setupAlignments?.[0].seats).toEqual([s.seat('pianoplayer')]);
	});

	it('opens the first night with the pick when no Townsfolk is evil yet', () => {
		const s = scenario(CAST);
		const step = firstNightSteps(s).find((x) => x.id === SETUP_ALIGNMENT_STEP);
		expect(step?.setupAlignments?.[0].done).toBe(false);
	});

	it('adds no step on other nights', () => {
		const s = scenario(CAST);
		const steps = withNightInfo([], s.game, s.characters, 'other');
		expect(steps.some((x) => x.id === SETUP_ALIGNMENT_STEP)).toBe(false);
	});
});

describe('custom characters', () => {
	it('read "[1 Townsfolk is evil]" from their bracket text', () => {
		const character: Character = {
			id: 'hb',
			name: 'Homebrew',
			type: 'townsfolk',
			ability: 'You start knowing something. [1 Townsfolk is evil]',
			setup: true,
			reminders: [],
			remindersGlobal: [],
			special: []
		};
		const modifier = modifierFromText(character)!;
		expect(modifier.alignments).toEqual([{ type: 'townsfolk', alignment: 'evil', count: 1 }]);
		expect(modifier.notes).toEqual([]);
	});
});
