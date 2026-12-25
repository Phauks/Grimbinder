<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import {
		blockerCorners,
		mapUnit,
		spotGroups,
		type Blocker,
		type MapPoint,
		type RoomMap
	} from '#lib/ui/seating/room-map.ts';
	import { gripPoint, type MapArranging } from './map-arranging.svelte.ts';

	/**
	 * The room map (plan M105), under the seats in the theme's own colours: blockers (box,
	 * round or drawn) drawn faintly with their names, and the name over each group of seat
	 * spots. A seat on its spot is drawn by the board itself. With `room` (in Seating) a
	 * blocker or an empty spot can be dragged or tapped to pick it, a picked blocker shows its
	 * handles and turn knob, and Draw takes taps on the board as corners. With `hold` (in a game)
	 * a blocker, or a couch by its name or round its seats, is held and dragged (Trevor,
	 * 2026-12-25); what is held shows its edge.
	 */
	interface Props {
		map: RoomMap;
		board: { width: number; height: number };
		/** How many seats the table has: a spot for a seat past these is empty. */
		seats: number;
		/** Seating's room map arranging, while the map can be changed. */
		room?: MapArranging;
		/** Outside Seating: a couch or blocker held on the board can be dragged. */
		hold?: MapArranging;
		/** The empty spot a dragged seat would take if dropped now. */
		target?: string;
		/** A seat token's size in px: a spot's size. */
		size: number;
	}

	let { map, board, seats, room, hold, target, size }: Props = $props();
	const unit = $derived(mapUnit(board));
	const groups = $derived(spotGroups(map));
	const picked = $derived(room?.picked);
	const pickedBlocker = $derived(map.blockers.find((b) => b.id === picked));
	const pickedSpot = $derived(map.spots.find((s) => s.id === picked));
	const emptySpots = $derived(room ? map.spots.filter((s) => s.seat > seats) : []);
	const targetAt = $derived(target ? map.spots.find((s) => s.id === target)?.at : undefined);
	const label = (b: Blocker) => b.name ?? t('room.map.blocker');

	/** A blocker's corners in units from its centre (a box's or round shape's four). */
	function outline(b: Blocker): { x: number; y: number }[] {
		if (b.corners) return [...b.corners];
		const w = b.width / 2;
		const d = b.depth / 2;
		return [
			{ x: -w, y: -d },
			{ x: w, y: -d },
			{ x: w, y: d },
			{ x: -w, y: d }
		];
	}

	/** Where to draw a blocker: its box round its corners, turned about its centre. */
	function frame(b: Blocker) {
		const corners = outline(b);
		const minX = Math.min(...corners.map((c) => c.x));
		const minY = Math.min(...corners.map((c) => c.y));
		const w = Math.max(...corners.map((c) => c.x)) - minX;
		const d = Math.max(...corners.map((c) => c.y)) - minY;
		return {
			minX,
			minY,
			w,
			d,
			style: [
				`left: ${b.at.x}%`,
				`top: ${b.at.y}%`,
				`width: ${w * unit}px`,
				`height: ${d * unit}px`,
				`translate: ${minX * unit}px ${minY * unit}px`,
				`transform-origin: ${-minX * unit}px ${-minY * unit}px`,
				`rotate: ${b.turn}deg`
			].join('; ')
		};
	}

	const pct = (p: MapPoint) => `left: ${p.x}%; top: ${p.y}%`;
	const STRETCH = [
		{ cx: -1, cy: -1 },
		{ cx: 1, cy: -1 },
		{ cx: 1, cy: 1 },
		{ cx: -1, cy: 1 }
	] as const;
	const drawn = $derived(room?.drawing);
	const drawPoints = $derived(drawn ? [...drawn, ...(room?.pending ? [room.pending] : [])] : []);
</script>

{#snippet shape(b: Blocker, f: ReturnType<typeof frame>)}
	<svg viewBox="{f.minX} {f.minY} {f.w} {f.d}" aria-hidden="true">
		{#if b.shape === 'round'}
			<ellipse class="fill" cx={0} cy={0} rx={b.width / 2} ry={b.depth / 2} />
		{:else if b.shape === 'box'}
			<rect
				class="fill"
				x={-b.width / 2}
				y={-b.depth / 2}
				width={b.width}
				height={b.depth}
				rx={Math.min(2, b.width / 4, b.depth / 4)}
			/>
		{:else}
			<polygon
				class="fill"
				points={outline(b)
					.map((c) => `${c.x},${c.y}`)
					.join(' ')}
			/>
		{/if}
	</svg>
{/snippet}

{#if unit > 0 && (map.spots.length || map.blockers.length || drawn)}
	<div
		class="room-map"
		class:arranging={room !== undefined}
		class:drawing={drawn !== undefined}
		data-testid="room-map"
	>
		{#each map.blockers as b (b.id)}
			{@const f = frame(b)}
			{#if room}
				<button
					type="button"
					class="blocker"
					class:picked={picked === b.id}
					class:dragging={room.drag?.grip.id === b.id}
					style={f.style}
					aria-label={label(b)}
					aria-pressed={picked === b.id}
					data-blocker={b.shape}
					onpointerdown={(event) => room.dragStart(event, { kind: 'blocker', id: b.id })}
					onpointermove={(event) => room.dragMove(event)}
					onpointerup={(event) => room.dragEnd(event)}
					onpointercancel={() => room.dragCancel()}
					onkeydown={(event) => room.nudge(event, { kind: 'blocker', id: b.id })}
				>
					{@render shape(b, f)}
				</button>
			{:else}
				<div
					class="blocker"
					class:holdable={hold}
					class:held={hold?.drag?.grip.id === b.id}
					style={f.style}
					data-blocker={b.shape}
					{@attach hold?.holding({ kind: 'blocker', id: b.id })}
				>
					{@render shape(b, f)}
				</div>
			{/if}
			{#if b.name}
				<span class="name" style={pct(b.at)} aria-hidden="true">{b.name}</span>
			{/if}
		{/each}

		{#if hold}
			<svg class="couches" aria-hidden="true">
				{#each groups as group (group.name)}
					<polyline
						class="couch"
						class:held={hold.drag?.grip.id === group.name}
						points={[...group.spots, group.spots[0]]
							.slice(0, Math.max(2, group.spots.length))
							.map((s) => `${(s.at.x / 100) * board.width},${(s.at.y / 100) * board.height}`)
							.join(' ')}
						stroke-width={size * 1.4}
						data-testid="couch"
						{@attach hold.holding({ kind: 'group', id: group.name })}
					/>
				{/each}
			</svg>
		{/if}
		{#each groups as group (group.name)}
			<span
				class="name group"
				class:holdable={hold}
				{@attach hold?.holding({ kind: 'group', id: group.name })}
				style="{pct(group.at)}; --size: {size}px"
				aria-hidden="true"
				data-testid="spot-group">{group.name}</span
			>
		{/each}

		{#each emptySpots as spot (spot.id)}
			<button
				type="button"
				class="spot"
				class:picked={picked === spot.id}
				style="{pct(spot.at)}; --size: {size}px"
				aria-label={t('room.map.emptySpot', { n: spot.seat })}
				aria-pressed={picked === spot.id}
				data-testid="empty-spot"
				onpointerdown={(event) => room?.dragStart(event, { kind: 'spot', id: spot.id })}
				onpointermove={(event) => room?.dragMove(event)}
				onpointerup={(event) => room?.dragEnd(event)}
				onpointercancel={() => room?.dragCancel()}
				onkeydown={(event) => room?.nudge(event, { kind: 'spot', id: spot.id })}
			>
				{spot.seat}
			</button>
		{/each}

		{#if room && pickedSpot && pickedSpot.seat <= seats}
			<span class="ring picked" style="{pct(pickedSpot.at)}; --size: {size}px" aria-hidden="true"
			></span>
		{/if}

		{#if room && pickedBlocker && !drawn}
			{@const b = pickedBlocker}
			{@const knob = gripPoint(b, { kind: 'turn' }, board)}
			{@const top = gripPoint(b, { kind: 'top' }, board)}
			<svg class="stem" aria-hidden="true">
				<line x1="{top.x}%" y1="{top.y}%" x2="{knob.x}%" y2="{knob.y}%" />
			</svg>
			{#if b.corners}
				{#each blockerCorners(b, board) as at, index (index)}
					<button
						type="button"
						class="grip corner"
						style={pct(at)}
						aria-label={t('room.map.corner', { n: index + 1 })}
						data-testid="corner"
						onpointerdown={(event) => room.dragStart(event, { kind: 'corner', id: b.id, index })}
						onpointermove={(event) => room.dragMove(event)}
						onpointerup={(event) => room.dragEnd(event)}
						onpointercancel={() => room.dragCancel()}
					></button>
				{/each}
			{:else}
				{#each STRETCH as grip (`${grip.cx}${grip.cy}`)}
					<button
						type="button"
						class="grip stretch"
						style={pct(gripPoint(b, { kind: 'stretch', ...grip }, board))}
						aria-label={t('room.map.stretch')}
						data-testid="stretch"
						onpointerdown={(event) => room.dragStart(event, { kind: 'stretch', id: b.id, ...grip })}
						onpointermove={(event) => room.dragMove(event)}
						onpointerup={(event) => room.dragEnd(event)}
						onpointercancel={() => room.dragCancel()}
					></button>
				{/each}
			{/if}
			<button
				type="button"
				class="grip knob"
				style={pct(knob)}
				aria-label={t('room.map.turn')}
				data-testid="turn-knob"
				onpointerdown={(event) => room.dragStart(event, { kind: 'turn', id: b.id })}
				onpointermove={(event) => room.dragMove(event)}
				onpointerup={(event) => room.dragEnd(event)}
				onpointercancel={() => room.dragCancel()}
			></button>
		{/if}

		{#if targetAt}
			<span class="ring target" style="{pct(targetAt)}; --size: {size}px" aria-hidden="true"></span>
		{/if}

		{#if room && drawn}
			<!-- Draw: every tap on the board is a corner, its edge snapped to 15°. -->
			<div
				class="draw-surface"
				role="presentation"
				data-testid="draw-surface"
				onpointerdown={(event) => room.drawDown(event)}
				onpointermove={(event) => room.drawMove(event)}
				onpointerup={(event) => room.drawUp(event)}
				onpointercancel={() => (room.pending = undefined)}
			>
				<svg class="draft" aria-hidden="true">
					{#each drawPoints.slice(1) as p, i (i)}
						<line
							class:pending={room.pending !== undefined && i === drawPoints.length - 2}
							x1="{drawPoints[i].x}%"
							y1="{drawPoints[i].y}%"
							x2="{p.x}%"
							y2="{p.y}%"
						/>
					{/each}
				</svg>
				{#each drawn as p, i (i)}
					<span class="dot" class:first={i === 0 && drawn.length >= 3} style={pct(p)}></span>
				{/each}
			</div>
		{/if}
	</div>
{/if}

<style>
	.room-map {
		position: absolute;
		inset: 0;
		pointer-events: none;
	}
	/* Drawing an outline: the board's taps are corners, over the seats. */
	.room-map.drawing {
		z-index: var(--z-held);
	}
	.blocker {
		position: absolute;
		display: block;
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		touch-action: none;
	}
	.arranging .blocker,
	.arranging .spot,
	.arranging .grip {
		pointer-events: auto;
	}
	.arranging .blocker {
		cursor: grab;
	}
	.blocker.dragging {
		cursor: grabbing;
	}
	.blocker:focus-visible,
	.blocker.picked {
		outline: 0.15rem dashed var(--accent);
		outline-offset: 0.2rem;
		border-radius: var(--radius-md);
	}
	/* In a game: held, then dragged. */
	.holdable,
	.couch {
		pointer-events: auto;
		touch-action: none;
		user-select: none;
		-webkit-touch-callout: none;
	}
	.held {
		cursor: grabbing;
	}
	.blocker.held {
		outline: 0.15rem dashed var(--accent);
		outline-offset: 0.2rem;
		border-radius: var(--radius-md);
	}
	.couches {
		position: absolute;
		inset: 0;
	}
	/* Room for a finger round the seats on a couch; drawn only while it is held. */
	.couch {
		fill: none;
		stroke: transparent;
		stroke-linecap: round;
		stroke-linejoin: round;
		pointer-events: stroke;
	}
	.couch.held {
		stroke: var(--blocker-edge);
	}
	svg {
		display: block;
		width: 100%;
		height: 100%;
		overflow: visible;
	}
	.fill {
		fill: var(--blocker-fill);
		stroke: var(--blocker-edge);
		stroke-width: 0.25;
	}
	.name {
		position: absolute;
		translate: -50% -50%;
		max-width: 40%;
		overflow: hidden;
		font-family: var(--font-control);
		font-size: 0.8rem;
		line-height: 1.2;
		letter-spacing: 0.04em;
		color: var(--on-surface-muted);
		white-space: nowrap;
		text-overflow: ellipsis;
	}
	/* A group's name sits just over its highest spot. */
	.name.group {
		translate: -50% calc(-100% - var(--size) / 2 - 0.2rem);
	}
	/* Room for a finger over the name, which stays where it is. */
	.name.group.holdable {
		padding-block-start: 1.8rem;
	}
	.spot,
	.ring {
		position: absolute;
		width: var(--size);
		height: var(--size);
		translate: -50% -50%;
		border-radius: 50%;
	}
	.spot {
		display: grid;
		place-items: center;
		padding: 0;
		border: 0.15rem dashed var(--border);
		background: none;
		color: var(--on-surface-muted);
		font-family: var(--font-control);
		font-size: 1rem;
		cursor: grab;
		touch-action: none;
	}
	.spot.picked,
	.ring.picked {
		outline: 0.15rem dashed var(--accent);
		outline-offset: 0.25rem;
	}
	/* The spot a dragged seat would take, as a soft ring the size of a token. */
	.ring.target {
		border: 0.15rem dashed var(--accent);
	}
	.stem,
	.draft {
		position: absolute;
		inset: 0;
	}
	.stem line,
	.draft line {
		stroke: var(--accent);
		stroke-width: 0.12rem;
	}
	.draft line.pending {
		stroke-dasharray: 0.4rem 0.3rem;
	}
	/* Handles: a 44px target round a small mark. */
	.grip {
		position: absolute;
		width: var(--tap-target, 2.75rem);
		height: var(--tap-target, 2.75rem);
		translate: -50% -50%;
		padding: 0;
		border: 0;
		background: none;
		touch-action: none;
		cursor: grab;
	}
	.grip::before {
		content: '';
		position: absolute;
		inset: 50% auto auto 50%;
		width: 1rem;
		height: 1rem;
		translate: -50% -50%;
		background: var(--surface);
		border: 0.15rem solid var(--accent);
		border-radius: 0.2rem;
	}
	.grip.corner::before {
		border-radius: 50%;
	}
	.grip.knob::before {
		width: 1.4rem;
		height: 1.4rem;
		border-radius: 50%;
		background: var(--accent);
	}
	.draw-surface {
		position: absolute;
		inset: 0;
		pointer-events: auto;
		cursor: crosshair;
		touch-action: none;
	}
	.dot {
		position: absolute;
		width: 1rem;
		height: 1rem;
		translate: -50% -50%;
		background: var(--surface);
		border: 0.15rem solid var(--accent);
		border-radius: 50%;
	}
	/* The first corner closes the outline once there are three. */
	.dot.first {
		width: 1.6rem;
		height: 1.6rem;
		background: var(--accent);
	}
</style>
