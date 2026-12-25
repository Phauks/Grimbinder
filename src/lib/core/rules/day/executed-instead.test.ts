/**
 * Executed instead (`execution.insteadOf`): the Fall Guy may be executed in place of a player
 * of its alignment, only while it lives and its ability works
 * (Fall Guy).
 */
import { describe, expect, it } from 'vitest';
import { parseCharacterRules } from '#lib/core/data/character-rules.ts';
import { Issues } from '#lib/core/data/validate.ts';
import { scenario } from '#lib/core/testing/scenario.ts';
import { executedInstead, insteadCandidates } from './executed-instead.ts';

describe('executedInstead', () => {
	const base = scenario(['cardcounter', 'pianoplayer', 'apothecary', 'outlaw', 'fallguy']).becomes(
		'fallguy',
		'fallguy',
		'good'
	);

	it('lists a living Fall Guy, and none once it is dead', () => {
		expect(insteadCandidates(base.game, base.characters)).toEqual([
			{ seatId: base.seat('fallguy'), characterId: 'fallguy' }
		]);
		const dead = base.dies('fallguy');
		expect(insteadCandidates(dead.game, dead.characters)).toEqual([]);
		expect(executedInstead(dead.game, dead.seat('cardcounter'), dead.characters)).toEqual([]);
	});

	it('offers nothing for the Fall Guy itself, or while it is poisoned', () => {
		expect(executedInstead(base.game, base.seat('fallguy'), base.characters)).toEqual([]);
		const poisoned = base.poisoned('fallguy');
		expect(
			executedInstead(poisoned.game, poisoned.seat('cardcounter'), poisoned.characters)
		).toEqual([]);
	});

	it('reads insteadOf', () => {
		const issues = new Issues();
		expect(
			parseCharacterRules({ execution: { insteadOf: 'same-alignment' } }, 'x', issues)?.execution
		).toEqual({ insteadOf: 'same-alignment' });
		expect(
			parseCharacterRules({ execution: { insteadOf: 'anyone' } }, 'x', issues)?.execution
		).toEqual({ insteadOf: 'anyone' });
		parseCharacterRules({ execution: { insteadOf: 'nobody' } }, 'y', issues);
		expect(issues.list).toEqual(['y.execution.insteadOf: unknown value "nobody"']);
	});
});
