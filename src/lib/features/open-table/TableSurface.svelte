<script lang="ts">
	import {
		canHold,
		drawnOrder,
		onTable,
		sizeOfPiece,
		pileUnder,
		type ShownPiece
	} from '#lib/core/open-table/pieces.ts';
	import {
		carriedBy,
		cornerAt,
		sized,
		stretched,
		type AreaCorner,
		type HiddenArea
	} from '#lib/core/open-table/hidden-areas.ts';
	import type { LobbyPerson } from '#lib/core/sync/room-lobby.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import DiceLayer from './DiceLayer.svelte';
	import PieceFace from './PieceFace.svelte';
	import HiddenAreas from './HiddenAreas.svelte';
	import ScriptButtons from './ScriptButtons.svelte';
	import { cornersOf } from './piece-look.ts';
	import { pieceName } from './piece-words.ts';
	import type { SurfaceView } from './surface-view.svelte.ts';
	import type { TableLink } from './table-link.svelte.ts';

	/**
	 * The table itself: a piece is dragged to move it and pressed to choose it, and the table
	 * between them is dragged, pinched or scrolled to look around. A piece let go over one of its
	 * shape joins it as a pile, one let go over a bag goes in, and one let go under the table goes
	 * into this person's hand. Dice are picked, any number at once. With a keyboard, Enter chooses a piece, the arrows move it, R rolls a
	 * die, and + and - change a counter. A hidden area is dragged by its tab, or anywhere once a
	 * covered one is chosen, and made another size by its corners, or with Shift and the arrows.
	 */
	interface Props {
		table: TableLink;
		view: SurfaceView;
		/** Everyone here, this person's member id, and the room's code. */
		people: readonly LobbyPerson[];
		member: string;
		code: string | undefined;
		/** The id of the chosen piece or hidden area. */
		chosen: string | undefined;
		/** The ids of the picked dice. */
		picked: ReadonlySet<string>;
		/** The dice up close for a Big roll; none when they aren't. */
		lined: readonly string[];
		onclose: () => void;
		/** Whether DiceLayer draws the dice, so that the pieces under it don't. */
		solid: boolean;
		/** A piece was chosen, or with none the table between them pressed. */
		onchoose: (id: string | undefined) => void;
		/** A button of the table's scripts was pressed. */
		onbutton: (id: string) => void;
		/** Cut off from the room, so nothing can be moved. */
		offline: boolean;
		/** Where a card dragged from the hand is over the table now, to mark what it would join. */
		coming: { x: number; y: number; shape: ShownPiece['shape'] } | undefined;
		/** A piece is held under the table, over the hand. */
		overHand: boolean;
	}
	let {
		table,
		view,
		people,
		member,
		code,
		chosen,
		picked,
		lined,
		onclose,
		solid = $bindable(),
		onchoose,
		onbutton,
		offline,
		coming,
		overHand = $bindable()
	}: Props = $props();

	/** How far a finger moves, in CSS pixels, before it drags rather than presses. */
	const SLIP = 6;
	/** How wide a piece is on the screen, in CSS pixels, for its count to be full size. */
	const NEAR = 48;
	/** How wide a counter is, in CSS pixels, for its two ends to be big enough to press. */
	const STEPS_FROM = 96;
	/** What an arrow key moves a piece, in the table's units. */
	const STEP = 2;

	/** The fingers or the mouse down on the table now, where each was last. */
	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- nothing is drawn from it
	const down = new Map<number, { x: number; y: number }>();
	/** The press under way: on a piece or between them, and whether it has become a drag. */
	let press:
		| {
				pointer: number;
				id?: string;
				/** A hidden area's id, and the one to drag, by this corner or as it is. */
				area?: string;
				drags?: HiddenArea;
				corner?: AreaCorner;
				button?: string;
				step?: number;
				x: number;
				y: number;
				dx: number;
				dy: number;
				moved: boolean;
		  }
		| undefined;
	/** What was pressed without a drag, until the click that comes of it. */
	let pressed: { id?: string; button?: string; step?: number } | undefined;
	/** Which way the end of a counter that was pressed counts. */
	const stepOf = (target: EventTarget | null) =>
		Number((target as Element).closest<HTMLElement>('[data-step]')?.dataset.step) || undefined;
	let dragged = $state.raw<{ id: string; x: number; y: number }>();
	/** A hidden area while this person drags it, as it was and as it is now. */
	let draggedArea = $state.raw<{ from: HiddenArea; to: HiddenArea }>();
	const areas = $derived(
		draggedArea
			? table.hidden.map((area) => (area.id === draggedArea!.to.id ? draggedArea!.to : area))
			: table.hidden
	);
	/** What lies in it goes along. */
	const carried = $derived(draggedArea && carriedBy(draggedArea.from, draggedArea.to));

	const pieces = $derived([...(table.pieces?.values() ?? [])].sort(drawnOrder));
	/** The pile the dragged piece would join if it were let go now. */
	const onto = $derived.by(() => {
		if (coming) return pileUnder({ id: '', shape: coming.shape, count: 1 }, coming, pieces)?.id;
		const piece = dragged && table.pieces?.get(dragged.id);
		return piece && dragged && !overHand ? pileUnder(piece, dragged, pieces)?.id : undefined;
	});
	function placeOf(piece: ShownPiece): { x: number; y: number } {
		if (dragged?.id === piece.id) return dragged;
		const by = carried?.(piece);
		if (by) return onTable(piece.x + by.x, piece.y + by.y, view.table);
		return table.held[piece.id] ?? piece;
	}

	const isHeld = (id: string) => dragged?.id === id || !!table.held[id];

	const point = (event: { clientX: number; clientY: number }) => {
		const box = view.element!.getBoundingClientRect();
		return { x: event.clientX - box.left, y: event.clientY - box.top };
	};

	/** The hidden area under this, and whether and by which corner it can be dragged here. */
	function areaAt(target: EventTarget | null) {
		const on = (target as Element).closest<HTMLElement>('[data-area]');
		const area = on && table.hidden.find(({ id }) => id === on.dataset.area);
		if (!area) return undefined;
		const corner = on.dataset.corner?.split(',').map(Number) as AreaCorner | undefined;
		return { area: area.id, corner, drags: corner || on.dataset.held ? area : undefined };
	}
	const moveArea = ({ id, x, y, width, height, angle }: HiddenArea) =>
		table.act({ do: 'area-move', id, x, y, width, height, ...(angle ? { angle } : {}) });

	function pointerdown(event: PointerEvent) {
		if (event.pointerType === 'mouse' && event.button !== 0) return;
		pressed = undefined;
		const at = point(event);
		down.set(event.pointerId, at);
		view.element!.setPointerCapture(event.pointerId);
		if (down.size > 1) {
			// A second finger zooms, so what the first one held goes back where it was.
			letGo();
			return;
		}
		const id = (event.target as Element).closest<HTMLElement>('[data-piece]')?.dataset.piece;
		const piece = id === undefined ? undefined : table.pieces?.get(id);
		const under = view.at(at.x, at.y);
		const area = areaAt(event.target);
		const from = area?.drags && (area.corner ? cornerAt(area.drags, area.corner) : area.drags);
		const start = piece ?? from;
		press = {
			pointer: event.pointerId,
			id: piece?.id,
			...area,
			button: (event.target as Element).closest<HTMLElement>('[data-script]')?.dataset.script,
			step: stepOf(event.target),
			...at,
			dx: start ? start.x - under.x : 0,
			dy: start ? start.y - under.y : 0,
			moved: false
		};
	}

	function pointermove(event: PointerEvent) {
		const before = down.get(event.pointerId);
		if (!before) return;
		const at = point(event);
		if (down.size === 2) {
			const other = [...down].find(([id]) => id !== event.pointerId)![1];
			const apart = (p: { x: number; y: number }) => Math.hypot(p.x - other.x, p.y - other.y);
			view.pan((at.x - before.x) / 2, (at.y - before.y) / 2);
			view.zoom(apart(at) / Math.max(apart(before), 1), (at.x + other.x) / 2, (at.y + other.y) / 2);
		} else if (press?.pointer === event.pointerId) {
			if (!press.moved && Math.hypot(at.x - press.x, at.y - press.y) < SLIP) return;
			press.moved = true;
			const piece = press.id === undefined ? undefined : table.pieces?.get(press.id);
			if (piece && !piece.locked && !offline) {
				const under = view.at(at.x, at.y);
				dragged = { id: piece.id, ...onTable(under.x + press.dx, under.y + press.dy, view.table) };
				overHand = canHold(piece.shape) && at.y > view.height;
				table.hold(dragged.id, dragged.x, dragged.y);
			} else if (press.drags && !offline) {
				const { drags, corner } = press;
				const under = view.at(at.x, at.y);
				const to = onTable(under.x + press.dx, under.y + press.dy, view.table);
				draggedArea = {
					from: drags,
					to: corner ? stretched(drags, corner, to) : { ...drags, ...to }
				};
			} else view.pan(at.x - before.x, at.y - before.y);
		}
		down.set(event.pointerId, at);
	}

	function pointerup(event: PointerEvent) {
		if (!down.delete(event.pointerId) || press?.pointer !== event.pointerId) return;
		if (dragged && overHand) table.act({ do: 'take', id: dragged.id, to: 'hand' });
		else if (dragged) table.act({ do: 'move', ...dragged, ...(onto ? { onto } : {}) });
		else if (draggedArea) moveArea(draggedArea.to);
		else if (!press.moved)
			pressed = { id: press.id ?? press.area, button: press.button, step: press.step };
		letGo();
	}

	function letGo() {
		press = dragged = draggedArea = undefined;
		overHand = false;
	}

	function pointercancel(event: PointerEvent) {
		down.delete(event.pointerId);
		if (press?.pointer === event.pointerId) letGo();
	}

	function wheel(event: WheelEvent) {
		event.preventDefault();
		const at = point(event);
		view.zoom(Math.exp(-event.deltaY / 500), at.x, at.y);
	}

	const ARROWS: Record<string, [number, number]> = {
		ArrowLeft: [-STEP, 0],
		ArrowRight: [STEP, 0],
		ArrowUp: [0, -STEP],
		ArrowDown: [0, STEP]
	};
	function keydown(event: KeyboardEvent, piece: ShownPiece) {
		const step = piece.counter !== undefined && { '+': 1, '=': 1, '-': -1 }[event.key];
		if (step && !offline) table.act({ do: 'count', id: piece.id, by: step });
		if (piece.die && event.key === 'r' && !offline) table.act({ do: 'roll', ids: [piece.id] });
		const by = ARROWS[event.key];
		if (!by || piece.locked || offline) return;
		event.preventDefault();
		table.act({
			do: 'move',
			id: piece.id,
			...onTable(piece.x + by[0], piece.y + by[1], view.table)
		});
	}
	/** The arrows move a hidden area, and with Shift its lower right corner. */
	function areaKeydown(event: KeyboardEvent, area: HiddenArea) {
		const by = ARROWS[event.key];
		if (!by || offline) return;
		event.preventDefault();
		if (!event.shiftKey)
			return void moveArea({ ...area, ...onTable(area.x + by[0], area.y + by[1], view.table) });
		const size = { width: area.width + by[0], height: area.height + by[1] };
		moveArea(sized(area, [1, 1], size));
	}
	/**
	 * Chooses on the click, not as the finger lifts: a phone's sheet would open under it, and the
	 * click land on one of its buttons. A screen reader's or the keyboard's has no press before it.
	 */
	function click(event: MouseEvent) {
		const target = event.target as Element;
		const id = target.closest<HTMLElement>('[data-piece]')?.dataset.piece ?? areaAt(target)?.area;
		const button = pressed
			? pressed.button
			: event.detail === 0 && target.closest<HTMLElement>('[data-script]')?.dataset.script;
		if (button) onbutton(button);
		else if (pressed?.step && pressed.id !== undefined && !offline)
			table.act({ do: 'count', id: pressed.id, by: pressed.step });
		else if (pressed) onchoose(pressed.id);
		else if (event.detail === 0 && id !== undefined) onchoose(id);
		pressed = undefined;
	}
</script>

<div
	class="surface"
	role="presentation"
	bind:this={view.element}
	bind:clientWidth={view.width}
	bind:clientHeight={view.height}
	onpointerdown={pointerdown}
	onpointermove={pointermove}
	onpointerup={pointerup}
	onpointercancel={pointercancel}
	onwheel={wheel}
	onclick={click}
	data-testid="open-table-surface"
>
	<div
		class="felt"
		role="group"
		aria-label={t('open-table.surface')}
		style:--unit="{view.scale}px"
		style:left="{view.left}px"
		style:top="{view.top}px"
		style:width="{view.table.width * view.scale}px"
		style:height="{view.table.height * view.scale}px"
	>
		{#each pieces as piece (piece.id)}
			{@const place = placeOf(piece)}
			{@const size = sizeOfPiece(piece)}
			<button
				type="button"
				class="piece"
				style:left="calc({place.x} * var(--unit))"
				style:top="calc({place.y} * var(--unit))"
				style:--piece-width="calc({size.width} * var(--unit))"
				style:height="calc({size.height} * var(--unit))"
				style:rotate="{piece.turn * 90}deg"
				data-piece={piece.id}
				data-shape={cornersOf(piece)}
				data-moving={(!dragged && !!table.held[piece.id]) || undefined}
				data-dragged={dragged?.id === piece.id || undefined}
				data-onto={onto === piece.id || undefined}
				data-locked={piece.locked || undefined}
				aria-pressed={chosen === piece.id || picked.has(piece.id)}
				aria-label={pieceName(piece)}
				onkeydown={(event) => keydown(event, piece)}
				data-testid="open-table-piece"
			>
				<PieceFace {piece} {solid} steps={!offline && size.width * view.scale >= STEPS_FROM} />
				{#if piece.count > 1}<span
						class="count"
						style:rotate="{piece.turn * -90}deg"
						style:--near={Math.min(1, (size.width * view.scale) / NEAR)}
						><CountBadge count={piece.count} times /></span
					>{/if}
			</button>
		{/each}
		<HiddenAreas {table} {areas} {people} {member} {code} {chosen} onkeydown={areaKeydown} />
		{#if table.pieces}<ScriptButtons
				buttons={table.buttons}
				pieces={table.pieces}
				{placeOf}
				{offline}
			/>{/if}
	</div>
	<DiceLayer
		{pieces}
		{placeOf}
		{isHeld}
		{view}
		onsolid={(now) => (solid = now)}
		onlanded={(landed) => table.settle(landed)}
		{lined}
		{picked}
		onpick={onchoose}
		{onclose}
	/>
	{#if table.pieces && !pieces.length && !areas.length}<div class="none">
			<NoneState icon="deal" text={t('open-table.empty')} fill />
		</div>{/if}
</div>

<style>
	.surface {
		position: relative;
		flex: 1;
		min-height: 0;
		overflow: hidden;
		/* The table owns every touch: a finger moves a piece or the table, never the page. */
		touch-action: none;
		user-select: none;
		cursor: grab;
	}
	.felt {
		position: absolute;
		border-radius: calc(2 * var(--unit));
		background: var(--open-table);
		box-shadow: var(--button-ring);
	}
	.piece {
		position: absolute;
		width: var(--piece-width);
		/* As big as it is on the table, however small that is from here. */
		min-width: 0;
		min-height: 0;
		translate: -50% -50%;
		padding: 0;
		border: 0;
		border-radius: calc(var(--piece-width) * 0.08);
		background: none;
		font: inherit;
		cursor: grab;
	}
	.piece[data-shape='token'] {
		border-radius: 50%;
	}
	.piece[data-locked] {
		cursor: pointer;
	}
	/* Someone else has it in hand: it follows their finger between the places the room sends. */
	.piece[data-moving] {
		z-index: var(--z-above);
		transition:
			left var(--duration-fast) linear,
			top var(--duration-fast) linear;
	}
	.piece[data-dragged] {
		z-index: var(--z-above);
		cursor: grabbing;
		opacity: 0.85;
	}
	.piece[aria-pressed='true'],
	.piece[data-onto] {
		outline: calc(0.2 * var(--u)) solid var(--accent);
		outline-offset: calc(0.2 * var(--u));
	}
	.piece[data-onto] {
		outline-style: dashed;
	}
	/* Smaller on a piece seen from far off, so it never hides it. */
	.count {
		position: absolute;
		right: -0.4rem;
		bottom: -0.4rem;
		scale: max(var(--near), 0.5);
	}
	.none {
		position: absolute;
		inset: 0;
		display: grid;
		pointer-events: none;
	}
</style>
