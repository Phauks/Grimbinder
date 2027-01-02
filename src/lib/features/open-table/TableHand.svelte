<script lang="ts">
	import { sizeOfPiece, type OwnPiece, type PieceShape } from '#lib/core/open-table/pieces.ts';
	import type { Snippet } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import PieceFace from './PieceFace.svelte';
	import { cornersOf, ratioOf } from './piece-look.ts';
	import { pieceName } from './piece-words.ts';
	import type { SurfaceView } from './surface-view.svelte.ts';

	/**
	 * This person's own hand, along the foot of the open table: a piece is pressed to choose it,
	 * or dragged up onto the table to play it face up. It is always there, so a first card never
	 * moves the table.
	 */
	interface Props {
		hand: readonly OwnPiece[];
		view: SurfaceView;
		chosen: string | undefined;
		onchoose: (id: string) => void;
		onplay: (piece: OwnPiece, at: { x: number; y: number }) => void;
		/** Where a piece dragged out of it is over the table, for the table to mark. */
		coming: { x: number; y: number; shape: PieceShape } | undefined;
		/** Something is held over it, to be taken into it. */
		over: boolean;
		offline: boolean;
		/** What is done with the table's dice, at the end of its heading. */
		dice: Snippet;
	}
	let {
		hand,
		view,
		chosen,
		onchoose,
		onplay,
		coming = $bindable(),
		over,
		offline,
		dice
	}: Props = $props();

	/** How far a finger moves, in CSS pixels, before it drags rather than presses. */
	const SLIP = 6;
	let press: { pointer: number; x: number; y: number } | undefined;
	/** The press became a drag, so the click that ends it chooses nothing. */
	let slid = false;
	let dragged = $state.raw<{ piece: OwnPiece; x: number; y: number }>();

	function pointerdown(event: PointerEvent) {
		if (event.pointerType === 'mouse' && event.button !== 0) return;
		slid = false;
		press = { pointer: event.pointerId, x: event.clientX, y: event.clientY };
		(event.currentTarget as Element).setPointerCapture(event.pointerId);
	}
	function pointermove(event: PointerEvent, piece: OwnPiece) {
		if (press?.pointer !== event.pointerId || offline) return;
		const { clientX: x, clientY: y } = event;
		if (!dragged && Math.hypot(x - press.x, y - press.y) < SLIP) return;
		slid = true;
		dragged = { piece, x, y };
		const at = view.under(x, y);
		coming = at && { ...at, shape: piece.shape };
	}
	function pointerup(event: PointerEvent, piece: OwnPiece) {
		if (press?.pointer !== event.pointerId) return;
		if (coming) onplay(piece, coming);
		letGo();
	}
	function letGo() {
		press = dragged = coming = undefined;
	}
	/** On the click, not as the finger lifts, so it never lands on the sheet this opens. */
	function click(event: MouseEvent, id: string) {
		if (event.detail === 0 || !slid) onchoose(id);
	}
</script>

<section class="hand" data-over={over || undefined} data-testid="open-table-hand">
	<header>
		<h2>{t('open-table.hand')}</h2>
		<CountBadge count={hand.length} />
		{@render dice()}
	</header>
	<div class="cards">
		{#each hand as piece (piece.id)}
			<button
				type="button"
				data-piece={piece.id}
				data-shape={cornersOf(piece)}
				style:--ratio={ratioOf(piece)}
				data-dragged={dragged?.piece.id === piece.id || undefined}
				aria-pressed={chosen === piece.id}
				aria-label={pieceName(piece)}
				onpointerdown={pointerdown}
				onpointermove={(event) => pointermove(event, piece)}
				onpointerup={(event) => pointerup(event, piece)}
				onpointercancel={letGo}
				onclick={(event) => click(event, piece.id)}
				data-testid="open-table-held"><PieceFace {piece} /></button
			>
		{:else}
			<p class="none">{t('open-table.handEmpty')}</p>
		{/each}
	</div>
</section>
{#if dragged}
	<div
		class="ghost"
		style:left="{dragged.x}px"
		style:top="{dragged.y}px"
		style:--piece-width="{sizeOfPiece(dragged.piece).width * view.scale}px"
		style:aspect-ratio={ratioOf(dragged.piece)}
	>
		<PieceFace piece={dragged.piece} />
	</div>
{/if}

<style>
	.hand {
		flex: none;
		display: grid;
		gap: var(--space-2);
		padding: var(--space-2) var(--space-3);
		border-top: var(--border-width) solid var(--border);
		background: var(--surface);
	}
	.hand[data-over] {
		box-shadow: inset 0 0 0 calc(0.25 * var(--u)) var(--accent);
	}
	header {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}
	h2,
	p {
		margin: 0;
	}
	h2 {
		white-space: nowrap;
		font-size: 1rem;
	}
	p {
		color: var(--on-surface-muted);
		font-size: 0.85rem;
	}
	.cards {
		display: flex;
		justify-content: safe center;
		align-items: center;
		gap: var(--space-2);
		height: 5.25rem;
		overflow-x: auto;
		scrollbar-width: none;
	}
	button {
		--piece-width: min(3.5rem, 4.9rem * var(--ratio));
		flex: none;
		width: var(--piece-width);
		min-height: 0;
		aspect-ratio: var(--ratio);
		padding: 0;
		border: 0;
		border-radius: calc(var(--piece-width) * 0.08);
		background: none;
		font: inherit;
		cursor: grab;
		/* Sideways looks along the hand; up plays the card. */
		touch-action: pan-x;
		user-select: none;
	}
	button[data-shape='token'] {
		border-radius: 50%;
	}
	button[aria-pressed='true'] {
		outline: calc(0.2 * var(--u)) solid var(--accent);
		outline-offset: calc(0.1 * var(--u));
	}
	button[data-dragged] {
		opacity: 0.3;
	}
	.ghost {
		position: fixed;
		z-index: var(--z-above);
		width: var(--piece-width);
		translate: -50% -50%;
		opacity: 0.85;
		pointer-events: none;
	}
</style>
