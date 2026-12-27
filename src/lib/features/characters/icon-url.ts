import {
	defaultAlignment,
	GENERIC_ICON,
	homebrewImage,
	ICONS_PATH,
	type Alignment,
	type Character
} from '#lib/core/data/index.ts';
import { imageColourFor } from '#lib/core/data/image-colour.ts';
import { gameRuleset, gameTeamTone } from '#lib/features/reference/game-words.svelte.ts';
import { colouredIcon } from './coloured-icon.svelte.ts';
import { characterArt } from '#lib/features/art/art-packs.svelte.ts';

/**
 * A character's icon: its own images, which may differ by alignment: pass the alignment of the
 * player whose character it is (Trevor, 2026-10-16: a reminder shows the alignment of the
 * player who put it down), else the type's usual one is used; the second image is its
 * flipped-alignment icon. One with a colour of its own (`imageColour`) is shown in it. A
 * character with no image gets the generic icon.
 */
export function iconUrl(character: Character, alignment?: Alignment): string | undefined {
	// The device's chosen art pack first, for the characters it has a picture of (2026-12-17).
	const art = characterArt.picture(character.id, alignment ?? defaultAlignment(character.type));
	if (art) return art;
	const usual = defaultAlignment(character.type);
	const own = homebrewImage(
		character.image,
		character.type,
		alignment ?? usual,
		alignment !== undefined && usual !== undefined && alignment !== usual
	);
	if (!own) return FALLBACK_ICON_URL;
	const { imageColour } = character;
	if (!imageColour) return own;
	const team = alignment ?? defaultAlignment(character.type, gameRuleset()) ?? usual;
	const colour = imageColourFor(imageColour, team, gameTeamTone(team));
	return colour ? colouredIcon(own, colour, imageColour.strength) : own;
}

/**
 * A reminder token's owner icon, in its owner's alignment (Trevor, 2026-10-23: no setting):
 * the placing player's, else the character's usual one.
 */
export function reminderIconUrl(
	character: Character,
	alignment: Alignment | undefined
): string | undefined {
	return iconUrl(character, alignment);
}

/**
 * What to show instead when a character's icon fails to load (a dead link, a host that refuses
 * us, or offline): the generic icon, as when a character has no image (Trevor,
 * 2026-10-19), so a token never shows a broken image.
 */
export const FALLBACK_ICON_URL = `${ICONS_PATH}/${GENERIC_ICON}`;
