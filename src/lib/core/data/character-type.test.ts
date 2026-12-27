import { expect, test } from 'vitest';
import { defaultAlignment } from './character-type.ts';
import { MAIN_GAME } from './ruleset/main-game.ts';
import type { Ruleset } from './ruleset/types.ts';

test('a character starts on its type’s team in the game being played, which may be a third team', () => {
	expect([defaultAlignment('townsfolk'), defaultAlignment('demon')]).toEqual(['good', 'evil']);
	expect(defaultAlignment('traveller')).toBeUndefined();
	const withVampires: Ruleset = {
		...MAIN_GAME,
		types: [
			...MAIN_GAME.types.filter((t) => t.id !== 'outsider'),
			{ id: 'outsider', one: 'Vampire', many: 'Vampires', alignment: 'vampires' }
		],
		alignments: [
			...MAIN_GAME.alignments,
			{ id: 'vampires', name: 'Vampires', informed: true, win: [] }
		]
	};
	expect(defaultAlignment('outsider', withVampires)).toBe('vampires');
});
