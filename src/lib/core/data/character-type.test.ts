import { expect, test } from 'vitest';
import { defaultAlignment } from './character-type.ts';
import { BOTC } from './ruleset/botc.ts';
import type { Ruleset } from './ruleset/types.ts';

test('a character starts on its type’s team in the game being played, which may be a third team', () => {
	// Wiki (https://wiki.bloodontheclocktower.com/Character_Types): Clocktower's own types.
	expect([defaultAlignment('townsfolk'), defaultAlignment('demon')]).toEqual(['good', 'evil']);
	expect(defaultAlignment('traveller')).toBeUndefined();
	const withVampires: Ruleset = {
		...BOTC,
		types: [
			...BOTC.types.filter((t) => t.id !== 'outsider'),
			{ id: 'outsider', one: 'Vampire', many: 'Vampires', alignment: 'vampires' }
		],
		alignments: [...BOTC.alignments, { id: 'vampires', name: 'Vampires', informed: true, win: [] }]
	};
	expect(defaultAlignment('outsider', withVampires)).toBe('vampires');
});
