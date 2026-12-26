import type { PublicLook } from '#lib/core/sync/public-projection.ts';
import { DEFAULT_BOARD_LOOKS, type BoardLooks } from './board-looks.svelte.ts';
import type { BackgroundChoice } from './backgrounds.ts';

/**
 * The look the Storyteller's board shares with every other grim of the game (Trevor,
 * 2026-10-26: the shared grim keeps the same background whatever a player's own theme): its
 * background, vignette and logo. A picture of the Storyteller's own is uploaded to the room
 * (Trevor, 2026-10-26: "Images should be uploaded and shared"), which names it by its hash
 * (HostTable.showLook), as a background made of layers is; until then it shows as none.
 */
export function lookOf(choice: BackgroundChoice, looks: BoardLooks): PublicLook {
	return {
		...(choice.kind === 'script' ? { background: 'script' } : {}),
		...(choice.kind === 'image' || choice.kind === 'layers' ? { background: choice.kind } : {}),
		...(looks.vignette ? { vignette: looks.vignetteStrength } : {}),
		...(looks.logo ? { logo: looks.logoOpacity } : {})
	};
}

/** What another device draws for a shared look; before one arrives, the usual vignette and logo. */
export interface DrawnLook {
	/** The script's own image, when it has one. */
	script: boolean;
	/** The room's picture, by its hash (core/sync/room-images.ts). */
	image?: string;
	/** The room's layered background, by its hash (core/sync/room-background.ts). */
	layers?: string;
	/** The room's nomination clock, by its hash (core/sync/room-clock.ts). */
	clock?: string;
	vignette?: number;
	logo?: number;
}

export function drawnLook(look: PublicLook | undefined): DrawnLook {
	if (!look)
		return {
			script: false,
			vignette: DEFAULT_BOARD_LOOKS.vignetteStrength,
			logo: DEFAULT_BOARD_LOOKS.logoOpacity
		};
	const { background } = look;
	return {
		script: background === 'script',
		...(background === 'image' && look.image ? { image: look.image } : {}),
		...(background === 'layers' && look.layers ? { layers: look.layers } : {}),
		...(look.clock ? { clock: look.clock } : {}),
		...(look.vignette !== undefined ? { vignette: look.vignette } : {}),
		...(look.logo !== undefined ? { logo: look.logo } : {})
	};
}
