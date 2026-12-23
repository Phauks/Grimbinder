import { describe, expect, it } from 'vitest';
import { isCustomCharacter } from '#lib/core/data/character-type.ts';
import { GENERIC_ICON, ICONS_PATH } from '#lib/core/data/icons.ts';
import { nightRules } from '#lib/core/testing/games/game-files.test-support.ts';
import { iconUrl } from '#lib/features/characters/icon-url.ts';
import { roleCharacter } from './roles.ts';

describe('a one night role drawn as a character', () => {
	it.each(['before-sunup', 'pie-thief'] as const)(
		'has its picture in %s, and no Custom tag',
		(id) => {
			const game = nightRules(id);
			for (const role of game.types) {
				const character = roleCharacter(game, role.id);
				expect(iconUrl(character)).toBe(`${ICONS_PATH}/${id}/${role.id}.svg`);
				expect(isCustomCharacter(character)).toBe(false);
			}
		}
	);

	it('shows its file’s picture, or the plain one', () => {
		const game = nightRules('before-sunup');
		const [first] = game.types;
		const own = (type: object) => ({
			...game,
			types: [{ ...first, id: 'own', one: 'Own', image: undefined, ...type }]
		});
		const picture = '/data/icons/generic/x.svg';
		expect(iconUrl(roleCharacter(own({ image: picture }), 'own'))).toBe(picture);
		expect(iconUrl(roleCharacter(own({}), 'own'))).toBe(`${ICONS_PATH}/${GENERIC_ICON}`);
	});
});
