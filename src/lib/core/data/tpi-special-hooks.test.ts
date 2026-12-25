/**
 * TPI `special` hooks on a custom character become rules parts (M58, P7), so a script from
 * another tool behaves like our official characters: the Vote Snatcher
 * (Vote Snatcher), the Ballot Burner
 * (Ballot Burner) and the Night Owl
 * (Night Owl).
 */
import { describe, expect, it } from 'vitest';
import { testGameData } from '#lib/core/testing/game-data.ts';
import { scenario } from '#lib/core/testing/scenario.ts';
import { toScript, loadScript } from './script.ts';
import { voteWorth } from '#lib/core/rules/day/vote-weights.ts';

const data = testGameData();

const pickpocket = {
	id: 'pickpocket',
	name: 'Pickpocket',
	team: 'minion',
	ability: 'Each night, choose a player: their vote counts negatively tomorrow.',
	reminders: ['Robbed'],
	special: [{ type: 'vote', name: 'multiplier', value: -1 }]
};

const rulesOf = (entry: object) => loadScript([entry, 'outlaw'], data).script?.characters[0].rules;

describe('TPI special hooks as parts', () => {
	it('reads a vote multiplier as a vote weight on its reminder', () => {
		expect(rulesOf(pickpocket)).toEqual({ voteWeight: { reminder: 'Robbed', weight: -1 } });
		const script = toScript(
			loadScript([pickpocket, 'cardcounter', 'pianoplayer', 'deputy', 'outlaw'], data).script!
		);
		const s = scenario(['pickpocket', 'cardcounter', 'pianoplayer', 'deputy', 'outlaw'], {
			script
		}).reminder('cardcounter', 'pickpocket', 'Robbed');
		expect(voteWorth(s.game, s.seat('cardcounter'), s.characters)).toBe(-1);
	});

	it('keeps its own vote weight, and skips a multiplier with no single reminder to carry it', () => {
		const own = { voteWeight: { self: true, weight: 2 } };
		expect(rulesOf({ ...pickpocket, rules: own })).toEqual(own);
		expect(rulesOf({ ...pickpocket, reminders: ['Robbed', 'Other'] })).toBeUndefined();
	});

	it('reads a hidden vote as secret voting and night open eyes as waking with evil', () => {
		const grinder = { ...pickpocket, reminders: [], special: [{ type: 'vote', name: 'hidden' }] };
		expect(rulesOf(grinder)).toEqual({ voting: { secret: true } });
		const nightowl = {
			...pickpocket,
			reminders: [],
			special: [{ type: 'player', name: 'open-eyes', time: 'night' }]
		};
		expect(rulesOf(nightowl)).toEqual({ wakesWithEvil: true });
	});

	it('reads giving out the characters before the game as a setup with no bag', () => {
		const handdealt = {
			...pickpocket,
			reminders: [],
			special: [{ type: 'ability', name: 'distribute-roles', time: 'pregame' }]
		};
		expect(rulesOf(handdealt)).toEqual({
			setupModifier: {
				summary: 'Storyteller assigns characters',
				ops: [],
				notes: ['No bag: the Storyteller chooses each player’s character.']
			}
		});
		// Its own [brackets] are read instead.
		expect(
			rulesOf({ ...handdealt, ability: 'x [+1 Outsider]', setup: true })?.setupModifier
		).toBeUndefined();
	});
});
