import { describe, expect, it } from 'vitest';
import { isCustomCharacter } from '#lib/core/data/character-type.ts';
import { GENERIC_ICON, ICONS_PATH } from '#lib/core/data/icons.ts';
import { nightRules } from '#lib/core/testing/games/game-files.test-support.ts';
import { iconUrl } from '#lib/features/characters/icon-url.ts';
import { ICON_COLOURS } from '#lib/core/data/image-colour.ts';
import { roleCharacter } from './roles.ts';

describe('a one night role drawn as a character', () => {
	it.each(['before-sunup', 'pie-thief'] as const)(
		'has its picture in %s, and no Custom tag',
		(id) => {
			const game = nightRules(id);
			for (const role of game.types) {
				const character = roleCharacter(game, role.id);
				expect(role.image).toContain(`${ICONS_PATH}/emoji/`);
				expect(iconUrl(character)).toBe(role.image);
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

	it('a role’s picture takes its side’s colour, or grey for a side with none', () => {
		const game = nightRules('before-sunup');
		const colourOf = (colour: 'red' | 'purple' | undefined, noTeam?: 'original') =>
			roleCharacter(
				{
					alignments: [{ id: 'side', name: 'Side', colour }],
					types: [
						{
							...game.types[0],
							alignment: 'side',
							image: 'x.svg',
							imageColour: { colour: 'team', noTeam }
						}
					]
				},
				game.types[0].id
			).imageColour?.colour;
		expect(colourOf('red')).toBe(ICON_COLOURS.red);
		expect(colourOf('purple')).toBe(ICON_COLOURS.purple);
		expect(colourOf(undefined)).toBe(ICON_COLOURS.grey);
		expect(colourOf(undefined, 'original')).toBeUndefined();
	});
});
