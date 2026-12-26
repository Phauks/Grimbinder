import type { PictureState } from '#lib/core/protocol/pictures/picture-check.ts';
import { heldPicture } from '#lib/features/pictures/held-picture.svelte.ts';
import { saveBackground } from './backgrounds.ts';
import { boardBackground } from './board-background.svelte.ts';

/**
 * The room turned down a game's background, which didn't pass the picture check. Taken out, the
 * game has none; with an admin asked, only the Storyteller's own board shows it meanwhile.
 */
export async function backgroundRefused(
	gameId: string,
	picture: Blob,
	state: PictureState
): Promise<void> {
	if ((await heldPicture.settle(picture, state)) !== 'gone') return;
	await saveBackground({ gameId }, { kind: 'none' });
	const { context } = boardBackground;
	if (context?.gameId === gameId) context.onChange();
}
