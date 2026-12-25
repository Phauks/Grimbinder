import { isBundledGame } from './ruleset/index.ts';
import { movedGame } from './ruleset/moved-games.ts';
import type { Alignment, Character } from './types.ts';

/**
 * Character icons are plain Noto Emoji in `static/data/icons/` (written by
 * `npm run icons:characters`, Trevor 2026-12-17): one `<edition>/<id>.svg` per character,
 * the same for either alignment. A token's rim and word band show its team, so the icon
 * needs no team colour of its own (Trevor, 2026-12-17).
 */

/** URL path of the icons folder, as served from `static/`. */
export const ICONS_PATH = '/data/icons';

/** The emoji anyone can choose for a character of their own (`icon-emoji.json` names them). */
const EMOJI_PATH = `${ICONS_PATH}/emoji/`;

export const emojiIcon = (name: string): string => `${EMOJI_PATH}${name}.svg`;

/** The emoji a picture is, by name; undefined for any other picture. */
export function emojiOfIcon(image: string): string | undefined {
	return image.startsWith(EMOJI_PATH) && image.endsWith('.svg')
		? image.slice(EMOJI_PATH.length, -4)
		: undefined;
}

/** The one night games in the app, whose roles have pictures here too, until they leave it. */
const ONE_NIGHT: readonly string[] = ['one-night', 'cheese-thief'];

/**
 * An official character's icon, relative to `ICONS_PATH`. Undefined for a character without
 * an edition (homebrew characters bring their own `image`).
 */
export function characterIcon(character: Character): string | undefined {
	if (character.edition) return `${character.edition}/${character.id}.svg`;
	// A game's own character (Classic Werewolf's Seer) has an emoji too (Trevor, 2026-12-17).
	// One of a game from a file brings its own `image`, as a homebrew character does.
	const { game } = character;
	return game && (isBundledGame(game) || movedGame(game) || ONE_NIGHT.includes(game))
		? `${character.game}/${character.id}.svg`
		: undefined;
}

/**
 * The generic icon, relative to `ICONS_PATH`: the face a homebrew character without an image
 * of its own gets, whatever its type.
 */
export const GENERIC_ICON = 'generic/character.svg';

/**
 * Which of a homebrew character's own images to show, following TPI's script schema
 * (script-schema.json, `image`): a list holds the character's regular icon, then its
 * flipped-alignment icon; a Traveller's holds unaligned, good, then evil. `flipped` is true
 * when the player's alignment is not the type's usual one. Missing entries fall back to the
 * first image.
 */
export function homebrewImage(
	image: string | readonly string[] | undefined,
	type: Character['type'],
	alignment: Alignment | undefined,
	flipped: boolean
): string | undefined {
	if (image === undefined || typeof image === 'string') return image || undefined;
	const pick =
		type === 'traveller'
			? alignment === 'good'
				? image[1]
				: alignment === 'evil'
					? image[2]
					: image[0]
			: flipped
				? image[1]
				: image[0];
	return pick || image[0] || undefined;
}
