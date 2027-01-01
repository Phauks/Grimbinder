<script lang="ts">
	import type { Character, CharacterId } from '#lib/core/data/index.ts';
	import type { PublicSeat } from '#lib/core/sync/public-projection.ts';
	import type { RoomPlayer } from '#lib/features/room/player.svelte.ts';
	import type { SeatPoint } from '#lib/ui/seating/seat-layout.ts';
	import NightInfoCard from './NightInfoCard.svelte';
	import type { NightPick } from './night-pick.svelte.ts';
	import { tellSeen } from './night-seen.svelte.ts';

	/** The question or card this player was given, at the middle of the ring (NightInfoCard). */
	interface Props {
		player: RoomPlayer;
		pick: NightPick;
		seats: readonly PublicSeat[];
		points: readonly SeatPoint[];
		board: { width: number; height: number };
		nameOf: (seat: PublicSeat) => string;
		characterOf: (id: CharacterId | undefined) => Character | undefined;
		/** Where it is on the board, in px, for what keeps clear of it. */
		box?: { x: number; y: number; w: number; h: number };
	}

	let {
		player,
		pick,
		seats,
		points,
		board,
		nameOf,
		characterOf,
		box = $bindable()
	}: Props = $props();

	const info = $derived(player.view?.nightInfo);
	tellSeen(() => player);

	const seatName = (seatId: string) => {
		const seat = seats.find((s) => s.seatId === seatId);
		return seat && nameOf(seat);
	};
</script>

{#if info && info.kind !== 'grimoire'}
	<NightInfoCard
		{info}
		picked={pick.seats}
		nameOf={seatName}
		{characterOf}
		onConfirm={(seats) => player.send({ type: 'night-answer', id: info.id, seats: [...seats] })}
		onClose={() => player.send({ type: 'night-close', id: info.id })}
		readOnly={!!player.view?.following}
		{points}
		{board}
		bind:box
	/>
{/if}
