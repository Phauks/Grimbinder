<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { arrangedFor } from '#lib/ui/seating/room-counts.ts';
	import { fadeMore } from '#lib/ui/fade-more.ts';
	import SideScrollbar from '#lib/ui/primitives/SideScrollbar.svelte';
	import type { RoomMap } from '#lib/ui/seating/room-map.ts';
	import { MAX_ROOM_SEATS, MIN_ROOM_SEATS, roomSeating } from '#lib/ui/seating/rooms.ts';
	import { inRoom } from '#lib/ui/seating/seat-layout.ts';
	import RoomPreview from './RoomPreview.svelte';

	/**
	 * A room drawn small for each number of players, side by side under its board (Trevor,
	 * 2026-12-25). Choosing one opens the room for that number. When each number is arranged on
	 * its own, a dot marks those that have been.
	 */
	interface Props {
		map: RoomMap;
		/** The number the board shows. */
		seats: number;
		onpick: (seats: number) => void;
	}
	let { map, seats, onpick }: Props = $props();

	const COUNTS = Array.from(
		{ length: MAX_ROOM_SEATS - MIN_ROOM_SEATS + 1 },
		(_, i) => MIN_ROOM_SEATS + i
	);
	const layout = $derived(inRoom(map));
	const arranged = $derived(arrangedFor(map));

	let row = $state<HTMLElement>();

	/** Keeps the open number in the middle, scrolling this row alone and never the page. */
	function centred(row: HTMLElement) {
		const open = row.children[seats - MIN_ROOM_SEATS] as HTMLElement | undefined;
		if (open) row.scrollLeft = open.offsetLeft - (row.clientWidth - open.clientWidth) / 2;
	}
</script>

<div class="box">
	<div
		class="counts"
		bind:this={row}
		role="group"
		aria-label={t('room.counts.all')}
		data-testid="room-counts"
		{@attach centred}
		{@attach fadeMore}
	>
		{#each COUNTS as players (players)}
			{@const own = arranged.includes(players)}
			<button
				type="button"
				class="count"
				aria-pressed={players === seats}
				aria-label={t(own ? 'room.counts.arranged' : 'room.counts.players', { n: players })}
				onclick={() => onpick(players)}
			>
				<RoomPreview {layout} seating={roomSeating(players)} />
				<span class="n" class:own>{players}</span>
			</button>
		{/each}
	</div>
	<SideScrollbar {row} label={t('room.counts.all')} />
</div>

<style>
	.box {
		position: relative;
		flex: none;
		min-width: 0;
		border-top: var(--card-border);
	}
	.counts {
		position: relative;
		display: flex;
		gap: var(--space-2);
		overflow-x: auto;
		padding: var(--space-2) var(--space-3);
		scrollbar-width: none;
	}
	.count {
		flex: none;
		width: calc(var(--u) * 7.5);
		padding: var(--space-1);
		border: var(--card-border);
		border-radius: var(--card-radius);
		background: var(--card-background);
		color: inherit;
		font: inherit;
		cursor: pointer;
	}
	.count[aria-pressed='true'] {
		border-color: var(--accent);
		color: var(--accent);
		font-weight: 600;
	}
	.n {
		position: relative;
	}
	/* Beside the number, so a dot moves nothing. */
	.own::after {
		content: '';
		position: absolute;
		top: 50%;
		left: calc(100% + 0.35em);
		width: 0.45em;
		height: 0.45em;
		translate: 0 -50%;
		border-radius: 50%;
		background: var(--accent);
	}
</style>
