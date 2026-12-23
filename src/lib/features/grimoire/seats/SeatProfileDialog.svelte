<script lang="ts">
	import type { Game, SeatId } from '#lib/core/model/index.ts';
	import { seatName } from '#lib/features/game/seat-label.ts';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import { roomHost } from '#lib/features/room/host.svelte.ts';
	import { wordsOf } from '#lib/core/sync/room-look.ts';
	import { seatFlagsOf } from './seat-flags.svelte.ts';
	import { seatPictureOf } from './seat-picture.ts';

	/** A seated player's profile on the board, from their avatar mark (Trevor, 2026-10-28). */
	let {
		open = $bindable(false),
		game,
		seatId
	}: { open?: boolean; game: Game; seatId: SeatId | undefined } = $props();

	const seat = $derived(seatId ? game.seats[seatId] : undefined);
	const pictureOf = seatPictureOf();
	const code = $derived(roomHost().code);
	// The player's tag-line and details, as their phone shared them (2026-11-01), and their flags.
	const member = $derived(roomHost().members.find((m) => m.seatId === seatId));
	const words = $derived(member && wordsOf(member));
	const flagsOf = seatFlagsOf();
</script>

{#if seat?.avatar && seatId}<LazyDialog
		load={() => import('#lib/features/player/PlayerProfileDialog.svelte')}
		bind:open
		name={seatName(game, seatId)}
		avatar={seat.avatar}
		picture={pictureOf(seatId)}
		frame={seat.frame}
		flags={flagsOf(seatId)}
		{words}
		friend={code ? { code, seatId } : undefined}
	/>{/if}
