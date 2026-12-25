/**
 * Exploding when executed (`execution.explodes`): executing the Powder Keg, while its ability
 * works, leaves only 3 players alive, then the pointing
 * (Powder Keg).
 */
import { describe, expect, it } from 'vitest';
import { parseCharacterRules } from '#lib/core/data/character-rules.ts';
import { Issues } from '#lib/core/data/validate.ts';
import { scenario } from '#lib/core/testing/scenario.ts';
import { explosionOf, survivorsLackDemon } from './explosion.ts';

describe('explosionOf', () => {
	const base = scenario(['powderkeg', 'outlaw', 'cardcounter', 'pianoplayer', 'deputy']);

	it('explodes for a living Powder Keg, not a dead one, and not for others', () => {
		const boom = { characterId: 'powderkeg', survivors: 3 };
		expect(explosionOf(base.game, base.seat('powderkeg'), base.characters)).toEqual(boom);
		const dead = base.dies('powderkeg');
		expect(explosionOf(dead.game, dead.seat('powderkeg'), dead.characters)).toBeUndefined();
		expect(explosionOf(base.game, base.seat('cardcounter'), base.characters)).toBeUndefined();
	});

	it('does not explode while poisoned or for a Drunk who thinks they are the Powder Keg', () => {
		// A Poisoned token needs a Apothecary in play.
		const poisoned = base.becomes('deputy', 'apothecary').poisoned('powderkeg');
		expect(explosionOf(poisoned.game, poisoned.seat('powderkeg'), poisoned.characters)).toBe(
			undefined
		);
		const drunk = base.drunk('powderkeg');
		expect(explosionOf(drunk.game, drunk.seat('powderkeg'), drunk.characters)).toBe(undefined);
	});

	it('says when the players left alive leave out the Demon', () => {
		const lives = (ids: string[]) => ids.map((id) => base.seat(id));
		expect(
			survivorsLackDemon(
				base.game,
				lives(['cardcounter', 'pianoplayer', 'deputy']),
				base.characters
			)
		).toBe(true);
		expect(
			survivorsLackDemon(base.game, lives(['outlaw', 'cardcounter', 'deputy']), base.characters)
		).toBe(false);
	});

	it('reads explodes as a whole number of survivors', () => {
		const issues = new Issues();
		expect(parseCharacterRules({ execution: { explodes: 3 } }, 'x', issues)?.execution).toEqual({
			explodes: 3
		});
		parseCharacterRules({ execution: { explodes: 0 } }, 'y', issues);
		parseCharacterRules({ execution: { explodes: 1.5 } }, 'z', issues);
		expect(issues.list).toEqual([
			'y.execution.explodes: expected a whole number above 0, got 0',
			'z.execution.explodes: expected a whole number above 0, got 1.5'
		]);
	});
});
