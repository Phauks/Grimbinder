<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import SeatDisc from '#lib/ui/seating/SeatDisc.svelte';
	import {
		canSpread,
		DEFAULT_SEAT_LAYOUT,
		fromRoomCarry,
		seatPoints,
		seatTokenSize,
		spreadEvenly,
		type SeatLayout
	} from '#lib/ui/seating/seat-layout.ts';
	import { roomMaps } from '#lib/features/board/device-notes.ts';
	import RoomMapLayer from '#lib/features/board/RoomMapLayer.svelte';
	import { SeatArranging, type SeatTable } from '#lib/features/board/seat-arranging.svelte.ts';
	import RoomMapTools from '#lib/features/grimoire/seats/RoomMapTools.svelte';

	/**
	 * The room map outside a game (Trevor, 2026-12-18: "you should be able to create a game
	 * space without going inside of a game", under Create): the room every new game starts in
	 * (`roomMaps`), laid out on a board with numbered seats. The furniture and the seats move
	 * as in a game's Seating (`SeatArranging`, `RoomMapTools`); a seat put on a place is where
	 * that seat number sits when a new game keeps its players.
	 */

	const MIN_SEATS = 5;
	const MAX_SEATS = 20;
	const carry = roomMaps.read();
	const seatIds = (n: number) => Array.from({ length: n }, (_, i) => `seat-${i + 1}`);
	const initial = Math.min(MAX_SEATS, Math.max(MIN_SEATS, carry?.sitting.length || 8));
	let count = $state(initial);
	const seating = $derived(seatIds(count));
	let layout = $state.raw<SeatLayout>(
		carry ? fromRoomCarry(carry, seatIds(initial)) : DEFAULT_SEAT_LAYOUT
	);

	let element = $state<HTMLElement>();
	let width = $state(0);
	let height = $state(0);
	const board = $derived({ width, height });

	function save(next: SeatLayout, seats: readonly string[] = seating) {
		layout = next;
		roomMaps.remember(next, seats);
	}

	// No game here: two seats swap where they are drawn, and the order is only their numbers.
	const table: SeatTable = {
		setLayout: (next) => save(next),
		swap: () => true,
		move: () => {}
	};

	const arrange: SeatArranging = new SeatArranging(() => ({
		table,
		seating,
		layout: shown,
		points,
		size,
		board,
		element
	}));
	arrange.arranging = true;

	const shown = $derived(arrange.pieces.shown(layout));
	const points = $derived(seatPoints(seating, shown, board));
	const size = $derived(width && height ? seatTokenSize(seating, shown, board) : 0);

	function setCount(n: number) {
		const seats = seatIds(n);
		// A seat taken away takes its place on the map with it; the rest keep theirs.
		const sits = Object.fromEntries(
			Object.entries(layout.sits).filter(([id]) => seats.includes(id))
		);
		const placed = Object.fromEntries(
			Object.entries(layout.placed).filter(([id]) => seats.includes(id))
		);
		count = n;
		save({ ...layout, sits, placed }, seats);
	}

	function distribute() {
		save(spreadEvenly(layout));
	}
</script>

<div class="editor" data-testid="room-map-editor">
	<div class="board" bind:this={element} bind:clientWidth={width} bind:clientHeight={height}>
		{#if size}
			<RoomMapLayer
				map={shown.map}
				{board}
				pieces={arrange.pieces}
				target={arrange.placeTarget}
				{size}
			/>
			{#each seating as id, i (id)}
				{@const at = arrange.shown[i]}
				<button
					type="button"
					class="seat"
					class:dragging={arrange.drag?.seatId === id}
					style:left="{at.x}%"
					style:top="{at.y}%"
					aria-label={t('room.map.seat', { n: i + 1 })}
					data-testid="seat"
					{@attach arrange.seat(id, () => points[i])}
				>
					<SeatDisc
						{size}
						name={t('room.map.seat', { n: i + 1 })}
						number={i + 1}
						drop={arrange.reorderTarget === id}
					/>
				</button>
			{/each}
		{/if}
	</div>
	<aside class="tools">
		<NumberSelect
			label={t('room.map.seats')}
			value={count}
			min={MIN_SEATS}
			max={MAX_SEATS}
			onchange={setCount}
		/>
		<Button variant="quiet" icon="spread" disabled={!canSpread(layout)} onclick={distribute}
			>Distribute</Button
		>
		<RoomMapTools pieces={arrange.pieces} />
	</aside>
</div>

<style>
	/* A phone: the board, then the tools under it, scrolling together. */
	.editor {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		height: 100%;
		min-height: 0;
		overflow: auto;
	}
	.board {
		position: relative;
		flex: none;
		height: 60dvh;
		border: 0.1rem dashed var(--border);
		border-radius: var(--radius-lg);
		touch-action: none;
		overflow: hidden;
	}
	/* A computer window: the board fills the page, the tools in a column beside it. */
	@media (min-width: 900px) {
		.editor {
			display: grid;
			grid-template-columns: minmax(0, 1fr) calc(var(--u) * 22);
			overflow: hidden;
		}
		.board {
			height: auto;
			min-height: 0;
		}
	}
	.seat {
		position: absolute;
		translate: -50% -50%;
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		cursor: grab;
		touch-action: none;
	}
	.seat.dragging {
		cursor: grabbing;
		z-index: var(--z-held);
	}
	.tools {
		display: flex;
		flex: none;
		flex-direction: column;
		gap: var(--space-3);
		min-height: 0;
	}
	@media (min-width: 900px) {
		.tools {
			overflow: auto;
		}
	}
</style>
