import { expect, it } from 'vitest';
import { ICONS_PATH } from '#lib/core/data/icons.ts';
import { NIGHT_GAMES } from '#lib/core/one-night/rules.ts';
import { iconUrl } from '#lib/features/characters/icon-url.ts';
import { roleCharacter } from './roles.ts';

it.each(NIGHT_GAMES)('every role of $name has its own picture', (game) => {
	for (const { id } of game.types) {
		expect(iconUrl(roleCharacter(game, id))).toBe(`${ICONS_PATH}/${game.id}/${id}.svg`);
	}
});
