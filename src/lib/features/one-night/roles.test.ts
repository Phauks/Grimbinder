import { describe, expect, it } from 'vitest';
import { isCustomCharacter } from '#lib/core/data/character-type.ts';
import { GENERIC_ICON, ICONS_PATH } from '#lib/core/data/icons.ts';
import { NIGHT_GAMES } from '#lib/core/one-night/rules.ts';
import { iconUrl } from '#lib/features/characters/icon-url.ts';
import { roleCharacter } from './roles.ts';

describe('a one night role drawn as a character', () => {
	it.each(NIGHT_GAMES)('has its own picture in $name, and no Custom tag', (game) => {
		for (const { id } of game.types) {
			const character = roleCharacter(game, id);
			expect(iconUrl(character)).toBe(`${ICONS_PATH}/${game.id}/${id}.svg`);
			expect(isCustomCharacter(character)).toBe(false);
		}
	});

	it('shows its file’s picture, or the plain one', () => {
		const [game] = NIGHT_GAMES;
		const [first] = game.types;
		const own = (type: object) => ({
			...game,
			types: [{ ...first, id: 'own', one: 'Own', ...type }]
		});
		const picture = '/data/icons/generic/x.svg';
		expect(iconUrl(roleCharacter(own({ image: picture }), 'own'))).toBe(picture);
		expect(iconUrl(roleCharacter(own({}), 'own'))).toBe(`${ICONS_PATH}/${GENERIC_ICON}`);
	});
});
