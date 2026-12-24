import { expect, it } from 'vitest';
import { ICONS_PATH } from '#lib/core/data/icons.ts';
import { NIGHT_GAMES } from '#lib/core/one-night/rules.ts';
import { iconUrl } from '#lib/features/characters/icon-url.ts';
import { ICON_COLOURS } from '#lib/core/data/image-colour.ts';
import { roleCharacter } from './roles.ts';

it('a role’s picture takes its side’s colour, or grey for a side with none', () => {
	const game = NIGHT_GAMES[0];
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

it.each(NIGHT_GAMES)('every role of $name has its own picture', (game) => {
	for (const { id } of game.types) {
		expect(iconUrl(roleCharacter(game, id))).toBe(`${ICONS_PATH}/${game.id}/${id}.svg`);
	}
});
