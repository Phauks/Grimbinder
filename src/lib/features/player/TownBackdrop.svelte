<script lang="ts">
	import type { ScriptMeta } from '#lib/core/data/index.ts';
	import { roomImagePath } from '#lib/core/sync/room-images.ts';
	import BoardBackdrop from '#lib/features/board/BoardBackdrop.svelte';
	import { roomBackground } from '#lib/features/board/room-background.svelte.ts';
	import type { DrawnLook } from '#lib/features/board/shared-look.ts';
	import { objectUrl } from './object-url.svelte.ts';
	import type { PlayerGrimTown } from './player-grim-town.ts';

	/**
	 * The Storyteller's background and vignette behind a players' grim, the same on every device
	 * whatever its own settings or theme (Trevor, 2026-10-26): the room's, or the board's own on the
	 * Storyteller's device.
	 */
	interface Props {
		look: DrawnLook;
		town?: PlayerGrimTown;
		/** The room its picture or layers come from. */
		room?: string;
		/** The script's: its own image is drawn only as a web link. */
		meta?: ScriptMeta;
		/** Behind the whole screen, as on the board, not only the town. */
		wholeScreen: boolean;
	}
	let { look, town, room, meta, wholeScreen }: Props = $props();

	const own = objectUrl(() => town?.picture);
	const scriptImage = $derived(
		/^https:\/\//.test(meta?.background ?? '') ? meta?.background : undefined
	);
</script>

<BoardBackdrop
	contained={!wholeScreen}
	url={own.current ??
		(look.image && room ? roomImagePath(room, look.image) : look.script ? scriptImage : undefined)}
	layers={town?.layers ?? roomBackground.of(room, look.layers)}
	vignette={look.vignette}
/>
