<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import SeatDisc from '#lib/ui/seating/SeatDisc.svelte';
	import {
		drawnLayout,
		inRoom,
		seatPoints,
		seatTokenSize,
		type SeatLayout
	} from '#lib/ui/seating/seat-layout.ts';
	import { addSpot, moveSpot, spotFor, spotSeat, type RoomMap } from '#lib/ui/seating/room-map.ts';
	import { canFollow, follow, setEach } from '#lib/ui/seating/room-counts.ts';
	import RoomMapLayer from '#lib/features/board/RoomMapLayer.svelte';
	import { SeatArranging, type SeatTable } from '#lib/features/board/seat-arranging.svelte.ts';
	import RoomMapTools from '#lib/features/grimoire/seats/RoomMapTools.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { roomSeating, type Room } from '#lib/ui/seating/rooms.ts';
	import RoomCounts from './RoomCounts.svelte';

	/**
	 * One room's page (Trevor, 2026-12-18: "you should be able to create a game space without
	 * going inside of a game"; 2026-12-19: several rooms, each configured on its own): its name,
	 * its map on a board with numbered seats, and a picture of it for each number of players,
	 * which opens that number (Trevor, 2026-12-25: "show how different player counts may affect
	 * where things should go"). Dragging a
	 * seat puts its spot there, so seat N sits there in every game started in this room; spots
	 * and blockers are arranged as in a game's Seating (`SeatArranging`, `RoomMapTools`). A spot
	 * for a seat past the number of seats shown stays on the map, empty. Every change is
	 * `onchange`'s to keep. A room from a ready-made layout is laid out again for another number
	 * of seats, until something in it is moved. Then it grows to fit, or each number is arranged
	 * on its own, whichever is chosen here (room-counts.ts).
	 */
	interface Props {
		room: Room;
		onchange: (room: Room) => void;
	}
	let { room, onchange }: Props = $props();

	const seating = $derived(roomSeating(room.seats));
	// The board's own copy: a drag changes it before the room is kept.
	// svelte-ignore state_referenced_locally
	let layout = $state.raw<SeatLayout>(inRoom(room.map));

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
		keep({ ...map, seats: room.seats });
	}

	function keep(map: RoomMap) {
		layout = { ...layout, placed: {}, gaps: {}, map };
		onchange({ ...room, map });
	}

	function show(seats: number) {
		arrange.room.picked = undefined;
		onchange({ ...room, seats });
	}

	// No game here: a seat dropped on another swaps their spots, as the order is only numbers.
	const table: SeatTable = {
		setLayout: (next) => save(next),
		swap: (a, b) => {
			const spot = spotFor(laid.map, seating.indexOf(a) + 1);
			const other = spotFor(laid.map, seating.indexOf(b) + 1);
			if (spot) save({ ...laid, map: spotSeat(laid.map, spot.id, seating.indexOf(b) + 1) });
			else if (other) save({ ...laid, map: spotSeat(laid.map, other.id, seating.indexOf(a) + 1) });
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

	/** The room as it is drawn here: a ready-made layout still its own is laid out for the seats. */
	const laid = $derived(drawnLayout(layout, seating, board));
	const shown = $derived(arrange.room.shown(laid));
	const points = $derived(seatPoints(seating, shown, board));
	const size = $derived(width && height ? seatTokenSize(seating, shown, board) : 0);
</script>

<div class="editor" data-testid="room-map-editor">
	<div class="board" bind:this={element} bind:clientWidth={width} bind:clientHeight={height}>
		{#if size}
			<RoomMapLayer
				map={shown.map}
				{board}
				seats={room.seats}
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
	<RoomCounts map={layout.map} seats={room.seats} onpick={show} />
	<aside class="tools">
		<TextField
			label={t('room.rooms.name')}
			value={room.name}
			oninput={(name: string) => onchange({ ...room, name })}
		/>
		<div class="fit">
			<Select
				label={t('room.counts.label')}
				value={layout.map.each ? 'each' : 'grow'}
				options={[
					{ value: 'grow', label: t('room.counts.grow') },
					{ value: 'each', label: t('room.counts.each') }
				]}
				onChange={(way) => keep(setEach(layout.map, way === 'each', room.seats))}
			/>
			<Button
				variant="quiet"
				icon="undo"
				disabled={!canFollow(layout.map, room.seats)}
				onclick={() => {
					arrange.room.picked = undefined;
					keep(follow(layout.map, room.seats));
				}}>{t('room.counts.reset', { n: room.seats })}</Button
			>
		</div>
		<RoomMapTools room={arrange.room} />
	</aside>
</div>

<style>
	/* A phone: the board, then the tools under it, scrolling together. */
	.editor {
		display: flex;
		flex-direction: column;
		height: 100%;
		min-height: 0;
		overflow: auto;
	}
	.board {
		position: relative;
		flex: none;
		height: 60dvh;
		/* A seat at the side keeps clear of the glass's edge. */
		margin-inline: var(--space-2);
		touch-action: none;
		overflow: hidden;
	}
	/* A computer window: the board fills the page, the tools in a column beside it. */
	@media (min-width: 900px) {
		.editor {
			display: grid;
			grid-template-columns: minmax(0, 1fr) calc(var(--u) * 22);
			grid-template-rows: minmax(0, 1fr) auto;
			overflow: hidden;
		}
		.board {
			height: auto;
			min-height: 0;
			margin-inline: 0;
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
		padding: var(--space-3) var(--page-gutter);
		border-top: var(--card-border);
	}
	.fit {
		display: grid;
		gap: var(--space-2);
	}
	@media (min-width: 900px) {
		.tools {
			grid-column: 2;
			grid-row: 1 / 3;
			padding: var(--space-3);
			border-top: 0;
			border-inline-start: var(--card-border);
			overflow: auto;
		}
	}
</style>
