<script lang="ts">
	import { roomImagePath } from '#lib/core/sync/room-images.ts';
	import BoardBackdrop from '#lib/features/board/BoardBackdrop.svelte';
	import { roomBackground } from '#lib/features/board/room-background.svelte.ts';
	import type { drawnLook } from '#lib/features/board/shared-look.ts';
	import { gameCallOf } from '#lib/features/voice/game-call.svelte.ts';
	import { objectUrl } from './object-url.svelte.ts';
	import type { PlayerGrimTown } from './player-grim-town.ts';

	/**
	 * The background of the players' grim: the one the Storyteller's board shares, or that of the
	 * place this device is in (plan M231).
	 */
	interface Props {
		look: ReturnType<typeof drawnLook>;
		town: PlayerGrimTown | undefined;
		/** The room its picture or layers load from. */
		room: string | undefined;
		/** The script's own background. */
		scriptImage: string | undefined;
		/** It is night in the game (BoardBackdrop). */
		night: boolean;
	}
	let { look, town, room, scriptImage, night }: Props = $props();
	const gameCall = gameCallOf();
	const place = $derived(gameCall?.placeLook);
	// The room's picture (Trevor, 2026-10-26), or the board's own on the Storyteller's device.
	const picture = objectUrl(() => town?.picture);
	const shared = $derived(
		look.image && room ? roomImagePath(room, look.image) : look.script ? scriptImage : undefined
	);
</script>

<BoardBackdrop
	contained
	url={place ? undefined : (picture.current ?? shared)}
	layers={place ?? town?.layers ?? roomBackground.of(room, look.layers)}
	vignette={look.vignette}
	{night}
/>
