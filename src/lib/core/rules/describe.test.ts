/**
 * Plain-words conditions for the Character reference page. They describe the conditions
 * `day-reminders.ts` evaluates; the reminders themselves are each character's `dayReminders` in
 * `data/rules/<id>.json`, linked to its wiki page (e.g. Ghost Rider).
 */
import { describe, expect, it } from 'vitest';
import { describeCause, describeImpairable, describeWhen } from './describe.ts';

const hedgewitch = { name: 'Hedge Hexer', type: 'minion' } as const;
const luckyhorseshoe = { name: 'Lucky Horseshoe', type: 'fabled' } as const;
const self = { self: true } as const;
const target = { target: true } as const;

describe('describeWhen', () => {
	it('defaults to the character being alive', () => {
		expect(describeWhen({ template: [self, { text: 'is alive' }] }, hedgewitch)).toBe(
			'Hedge Hexer is alive'
		);
	});

	it('says one line per player when the sentence names the token carrier', () => {
		expect(
			describeWhen(
				{ template: [self, { text: 'has chosen' }, target], when: { reminder: 'Cursed' } },
				hedgewitch
			)
		).toBe(
			'Hedge Hexer is alive; a player has Hedge Hexer’s “Cursed” reminder (one line per player)'
		);
		expect(describeWhen({ template: [self], when: { reminder: 'Day 3' } }, hedgewitch)).toBe(
			'Hedge Hexer is alive; a player has Hedge Hexer’s “Day 3” reminder'
		);
		// Understudy: only while the Bluffing player is alive (`targetAlive`).
		expect(
			describeWhen(
				{ template: [self], when: { reminder: 'Bluffing', targetAlive: true } },
				hedgewitch
			)
		).toBe('Hedge Hexer is alive; an alive player has Hedge Hexer’s “Bluffing” reminder');
	});

	it('describes dead, any, missing tokens and the alive count', () => {
		expect(describeWhen({ template: [self], when: { self: 'dead' } }, hedgewitch)).toBe(
			'Hedge Hexer is dead'
		);
		expect(
			describeWhen(
				{ template: [self], when: { self: 'any', noReminder: 'No Ability', minAlive: 5 } },
				hedgewitch
			)
		).toBe(
			'Hedge Hexer is in play, alive or dead; no player has Hedge Hexer’s “No Ability” reminder; at least 5 players are alive'
		);
	});

	it('describes a death cause in plain words', () => {
		expect(
			describeWhen(
				{ template: [self], when: { self: 'dead', cause: ['demon'] } },
				{ name: 'Ghost Rider', type: 'townsfolk' }
			)
		).toBe(
			'Ghost Rider is dead, killed by the Beast (shown, marked uncertain, when the cause was not recorded)'
		);
		const name = (id: string) => (id === 'hiredgun' ? 'Hired Gun' : id);
		expect(describeCause('execution')).toBe('executed');
		expect(describeCause('hiredgun', name)).toBe('killed by the Hired Gun');
		expect(
			describeWhen(
				{ template: [self], when: { self: 'dead', cause: ['execution', 'other'] } },
				hedgewitch
			)
		).toContain('dead, executed or died some other way');
	});

	it('treats Fabled and Loric as in play, never alive or dead', () => {
		expect(describeWhen({ template: [self] }, luckyhorseshoe)).toBe('Lucky Horseshoe is in play');
		expect(describeWhen({ template: [self], when: { self: 'any' } }, luckyhorseshoe)).toBe(
			'Lucky Horseshoe is in play'
		);
	});

	it('shows conditions it does not know yet as raw data instead of hiding them', () => {
		const when = { future: 2 } as unknown as Record<string, never>;
		expect(describeWhen({ template: [self], when }, hedgewitch)).toBe(
			'Hedge Hexer is alive; future: 2'
		);
	});
});

describe('describeImpairable', () => {
	it('names the character and the tokens', () => {
		expect(describeImpairable(hedgewitch)).toMatch(
			/^Hedge Hexer is alive and a Poisoned or Drunk reminder/
		);
	});
});
