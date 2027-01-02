<script lang="ts">
	import {
		canHold,
		drawnOrder,
		onTable,
		sizeOfPiece,
		pileUnder,
		type ShownPiece
	} from '#lib/core/open-table/pieces.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import DiceLayer from './DiceLayer.svelte';
	import PieceFace from './PieceFace.svelte';
	import ScriptButtons from './ScriptButtons.svelte';
	import TableScreens from './screens/TableScreens.svelte';
	import { cornersOf } from './piece-look.ts';
	import { pieceName } from './piece-words.ts';
	import { DRAWN, type SurfaceView } from './surface-view.svelte.ts';
	import type { TableLink } from './table-link.svelte.ts';

	/**
	 * The table itself: a piece is dragged to move it and pressed to choose it, and the table
	 * between them is dragged, pinched or scrolled to look around. A piece let go over one of its
	 * shape joins it as a pile, one let go over a bag goes in, and one let go under the table goes
	 * into this person's hand. Dice are picked, any number at once. With a keyboard, Enter chooses a piece, the arrows move it, R rolls a
	 * die, and + and - change a counter.
	 */
	interface Props {
		/** The room's (TableLink), or one being made (features/table-maker). */
		table: Pick<TableLink, 'pieces' | 'held' | 'buttons' | 'screens' | 'act' | 'hold' | 'settle'>;
		view: SurfaceView;
		/** The chosen piece's id. */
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
		/** A button of the table's scripts was pressed, or a screen that lies on the table. */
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

	const pieces = $derived([...(table.pieces?.values() ?? [])].sort(drawnOrder));
	/** The pile the dragged piece would join if it were let go now. */
	const onto = $derived.by(() => {
		if (coming) return pileUnder({ id: '', shape: coming.shape, count: 1 }, coming, pieces)?.id;
		const piece = dragged && table.pieces?.get(dragged.id);
		return piece && dragged && !overHand ? pileUnder(piece, dragged, pieces)?.id : undefined;
	});
	const placeOf = (piece: ShownPiece) =>
		dragged?.id === piece.id ? dragged : (table.held[piece.id] ?? piece);

	// Where a held piece is changes many times a second, so it is moved on its own element, and the
	// hundreds that lie still aren't looked at.
	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- nothing is drawn from it
	const nodes = new Map<string, HTMLElement>();
	$effect(() => {
		const held = Object.keys(table.held).filter((id) => !dragged && id);
		const moved = (dragged ? [...Object.keys(table.held), dragged.id] : held).flatMap((id) => {
			const [node, piece] = [nodes.get(id), table.pieces?.get(id)];
			if (!node || !piece) return [];
			const { x, y } = placeOf(piece);
			node.style.translate = `${(x - piece.x) * DRAWN}px ${(y - piece.y) * DRAWN}px`;
			node.toggleAttribute(dragged?.id === id ? 'data-dragged' : 'data-moving', true);
			return node;
		});
		return () => {
			for (const node of moved) {
				node.style.translate = '';
				node.removeAttribute('data-dragged');
				node.removeAttribute('data-moving');
			}
		};
	});
	const isHeld = (id: string) => dragged?.id === id || !!table.held[id];

	const point = (event: { clientX: number; clientY: number }) => {
		const box = view.element!.getBoundingClientRect();
		return { x: event.clientX - box.left, y: event.clientY - box.top };
	};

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
		press = {
			pointer: event.pointerId,
			id: piece?.id,
			button: (event.target as Element).closest<HTMLElement>('[data-script]')?.dataset.script,
			step: stepOf(event.target),
			...at,
			dx: piece ? piece.x - under.x : 0,
			dy: piece ? piece.y - under.y : 0,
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
			} else view.pan(at.x - before.x, at.y - before.y);
		}
		down.set(event.pointerId, at);
	}

	function pointerup(event: PointerEvent) {
		if (!down.delete(event.pointerId) || press?.pointer !== event.pointerId) return;
		if (dragged && overHand) table.act({ do: 'take', id: dragged.id, to: 'hand' });
		else if (dragged) table.act({ do: 'move', ...dragged, ...(onto ? { onto } : {}) });
		else if (!press.moved) pressed = { id: press.id, button: press.button, step: press.step };
		letGo();
	}

	function letGo() {
		press = dragged = undefined;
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
	/**
	 * Chooses on the click, not as the finger lifts: a phone's sheet would open under it, and the
	 * click land on one of its buttons. A screen reader's or the keyboard's has no press before it.
	 */
	function click(event: MouseEvent) {
		const target = event.target as Element;
		const id = target.closest<HTMLElement>('[data-piece]')?.dataset.piece;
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
		style:--unit="{DRAWN}px"
		style:translate="{view.left}px {view.top}px"
		style:scale={view.scale / DRAWN}
		style:width="{view.table.width * DRAWN}px"
		style:height="{view.table.height * DRAWN}px"
		data-moving={view.moving || undefined}
	>
		{#each pieces as piece (piece.id)}
			{@const size = sizeOfPiece(piece)}
			<button
				type="button"
				class="piece"
				style:left="{(piece.x - size.width / 2) * DRAWN}px"
				style:top="{(piece.y - size.height / 2) * DRAWN}px"
				style:--piece-width="{size.width * DRAWN}px"
				style:height="{size.height * DRAWN}px"
				style:rotate={piece.turn ? `${piece.turn * 90}deg` : undefined}
				style:--far={chosen === piece.id || onto === piece.id ? DRAWN / view.scale : undefined}
				{@attach (node) => {
					nodes.set(piece.id, node);
					return () => nodes.delete(piece.id);
				}}
				data-piece={piece.id}
				data-shape={cornersOf(piece)}
				data-onto={onto === piece.id || undefined}
				data-locked={piece.locked || undefined}
				aria-pressed={chosen === piece.id || picked.has(piece.id)}
				aria-label={pieceName(piece)}
				onkeydown={(event) => keydown(event, piece)}
				data-testid="open-table-piece"
			>
				<PieceFace
					{piece}
					{solid}
					steps={piece.counter !== undefined &&
						!offline &&
						size.width * view.restScale >= STEPS_FROM}
				/>
				{#if piece.count > 1}<span
						class="count"
						style:rotate={piece.turn ? `${piece.turn * -90}deg` : undefined}
						style:--size={(Math.min(Math.max((size.width * view.restScale) / NEAR, 0.5), 1) *
							DRAWN) /
							view.restScale}><CountBadge count={piece.count} times /></span
					>{/if}
			</button>
		{/each}
		{#if table.pieces}<TableScreens
				screens={table.screens}
				pieces={table.pieces}
				{placeOf}
				{offline}
			/><ScriptButtons buttons={table.buttons} pieces={table.pieces} {placeOf} {offline} />{/if}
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
	{#if table.pieces && !pieces.length}<div class="none">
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
		transform-origin: 0 0;
		border-radius: calc(2 * var(--unit));
		background: var(--open-table);
		box-shadow: var(--button-ring);
	}
	/* Kept as one picture while it moves. Not on an iPhone or an iPad, where a layer this large is
	   untried (platform-gaps.md): it is drawn anew for each step there. */
	@supports not (-webkit-touch-callout: none) {
		.felt[data-moving] {
			will-change: transform;
		}
	}
	.piece {
		position: absolute;
		width: var(--piece-width);
		/* As big as it is on the table, however small that is from here. */
		min-width: 0;
		min-height: 0;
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
	/* Both are marked on the element (`nodes`). Someone else has this one in hand: it follows their
	   finger between the places the room sends. */
	.piece:global([data-moving]) {
		z-index: var(--z-above);
		transition: translate var(--duration-fast) linear;
	}
	.piece:global([data-dragged]) {
		z-index: var(--z-above);
		cursor: grabbing;
		opacity: 0.85;
	}
	.piece[aria-pressed='true'],
	.piece[data-onto] {
		/* As thick on the screen from near and far. */
		outline: calc(0.2 * var(--u) * var(--far)) solid var(--accent);
		outline-offset: calc(0.2 * var(--u) * var(--far));
	}
	.piece[data-onto] {
		outline-style: dashed;
	}
	/* Smaller on a piece seen from far off, so it never hides it. */
	.count {
		position: absolute;
		right: -0.4em;
		bottom: -0.4em;
		font-size: calc(1rem * var(--size));
	}
	.none {
		position: absolute;
		inset: 0;
		display: grid;
		pointer-events: none;
	}
</style>
