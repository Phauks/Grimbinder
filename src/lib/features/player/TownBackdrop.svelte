<script lang="ts">
	import type { ScriptMeta } from '#lib/core/data/index.ts';
	import { parsePlayersPhase } from '#lib/core/rules/game-phase.ts';
	import { roomImagePath } from '#lib/core/sync/room-images.ts';
	import BoardBackdrop from '#lib/features/board/BoardBackdrop.svelte';
	import { roomBackground } from '#lib/features/board/room-background.svelte.ts';
	import type { DrawnLook } from '#lib/features/board/shared-look.ts';
	import { gameCallOf } from '#lib/features/voice/game-call.svelte.ts';
	import { objectUrl } from './object-url.svelte.ts';
	import type { PlayerGrimTown } from './player-grim-town.ts';

	/**
	 * The Storyteller's background and vignette behind a players' grim, the same on every device
	 * whatever its own settings or theme (Trevor, 2026-10-26): the room's, or the board's own on the
	 * Storyteller's device. In one of the room's places, that place's own (plan M231).
	 */
	interface Props {
		look: DrawnLook;
		/** The town as this device knows it; its own picture or layers only on the Storyteller's. */
		town?: Pick<PlayerGrimTown, 'picture' | 'layers' | 'now'>;
		/** The room its picture or layers come from. */
		room?: string;
		/** The script's: its own image is drawn only as a web link. */
		meta?: ScriptMeta;
		/** Behind the whole screen, as on the board, not only the town. */
		wholeScreen: boolean;
	}
	let { look, town, room, meta, wholeScreen }: Props = $props();

	const gameCall = gameCallOf();
	const place = $derived(gameCall?.placeLook);
	const own = objectUrl(() => town?.picture);
	const scriptImage = $derived(
		/^https:\/\//.test(meta?.background ?? '') ? meta?.background : undefined
	);
	const shared = $derived(
		look.image && room ? roomImagePath(room, look.image) : look.script ? scriptImage : undefined
	);
</script>

<BoardBackdrop
	contained={!wholeScreen}
	url={place ? undefined : (own.current ?? shared)}
	layers={place ?? town?.layers ?? roomBackground.of(room, look.layers)}
	vignette={look.vignette}
	night={parsePlayersPhase(town?.now)?.kind === 'night'}
/>
