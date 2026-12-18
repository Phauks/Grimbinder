<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import SeatDisc from '#lib/ui/seating/SeatDisc.svelte';
	import {
		DEFAULT_SEAT_LAYOUT,
		inRoom,
		seatPoints,
		seatTokenSize,
		type SeatLayout
	} from '#lib/ui/seating/seat-layout.ts';
	import { addSpot, moveSpot, spotFor, spotSeat, type RoomMap } from '#lib/ui/seating/room-map.ts';
	import { roomMaps } from '#lib/features/board/device-notes.ts';
	import RoomMapLayer from '#lib/features/board/RoomMapLayer.svelte';
	import { SeatArranging, type SeatTable } from '#lib/features/board/seat-arranging.svelte.ts';
	import RoomMapTools from '#lib/features/grimoire/seats/RoomMapTools.svelte';

	/**
	 * The room map outside a game (Trevor, 2026-12-18: "you should be able to create a game
	 * space without going inside of a game", under Create): the room every new game starts in
	 * (`roomMaps`), laid out on a board with numbered seats. Dragging a seat puts its spot
	 * there, so seat N sits there in every game; spots and blockers are arranged as in a
	 * game's Seating (`SeatArranging`, `RoomMapTools`). A spot for a seat past the number of
	 * seats shown stays on the map, empty.
	 */

	const MIN_SEATS = 5;
	const MAX_SEATS = 20;
	const saved = roomMaps.read();
	const seatIds = (n: number) => Array.from({ length: n }, (_, i) => `seat-${i + 1}`);
	const most = Math.max(0, ...(saved?.spots.map((s) => s.seat) ?? []));
	let count = $state(Math.min(MAX_SEATS, Math.max(MIN_SEATS, most || 8)));
	const seating = $derived(seatIds(count));
	let layout = $state.raw<SeatLayout>(saved ? inRoom(saved) : DEFAULT_SEAT_LAYOUT);

	let element = $state<HTMLElement>();
	let width = $state(0);
	let height = $state(0);
	const board = $derived({ width, height });

	/** No game here: a seat dragged anywhere is where its spot is. */
	function save(next: SeatLayout) {
		let map: RoomMap = next.map;
		for (const [id, at] of Object.entries(next.placed)) {
			const seat = seating.indexOf(id) + 1;
			if (seat < 1) continue;
			const spot = spotFor(map, seat);
			map = spot ? moveSpot(map, spot.id, at) : addSpot(map, at, seat);
			// The seat just dragged: its spot is picked, to name it or give it another seat.
			arrange.room.picked = spotFor(map, seat)?.id;
		}
		layout = { ...next, placed: {}, gaps: {}, map };
		roomMaps.remember(map);
	}

	// No game here: a seat dropped on another swaps their spots, as the order is only numbers.
	const table: SeatTable = {
		setLayout: (next) => save(next),
		swap: (a, b) => {
			const spot = spotFor(layout.map, seating.indexOf(a) + 1);
			const other = spotFor(layout.map, seating.indexOf(b) + 1);
			if (spot) save({ ...layout, map: spotSeat(layout.map, spot.id, seating.indexOf(b) + 1) });
			else if (other)
				save({ ...layout, map: spotSeat(layout.map, other.id, seating.indexOf(a) + 1) });
			return false;
		},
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

	const shown = $derived(arrange.room.shown(layout));
	const points = $derived(seatPoints(seating, shown, board));
	const size = $derived(width && height ? seatTokenSize(seating, shown, board) : 0);
</script>

<div class="editor" data-testid="room-map-editor">
	<div class="board" bind:this={element} bind:clientWidth={width} bind:clientHeight={height}>
		{#if size}
			<RoomMapLayer
				map={shown.map}
				{board}
				seats={count}
				room={arrange.room}
				target={arrange.spotTarget}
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
			onchange={(n) => (count = n)}
		/>
		<RoomMapTools room={arrange.room} />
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
