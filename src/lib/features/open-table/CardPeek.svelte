<script lang="ts">
	import type { OwnPiece, ShownPiece } from '#lib/core/open-table/pieces.ts';
	import { canRead } from '#lib/core/open-table/readable.ts';
	import PieceFace from './PieceFace.svelte';
	import { ratioOf } from './piece-look.ts';

	/**
	 * The card under the mouse, large for as long as Alt is held, as in Tabletop Simulator. It
	 * stands on the other side of the screen from the mouse, so it never hides what it shows.
	 */
	let { find }: { find: (id: string) => ShownPiece | OwnPiece | undefined } = $props();

	let over = $state.raw<{ id: string; left: boolean }>();
	let held = $state(false);
	const piece = $derived(held && over ? find(over.id) : undefined);

	function pointermove({ pointerType, target, clientX }: PointerEvent) {
		const on =
			pointerType === 'mouse' && target instanceof Element
				? target.closest<HTMLElement>('[data-piece]')?.dataset.piece
				: undefined;
		const left = clientX < innerWidth / 2;
		if (on !== over?.id || left !== over?.left)
			over = on === undefined ? undefined : { id: on, left };
	}
	function key(event: KeyboardEvent) {
		if (event.key !== 'Alt') return;
		held = event.type === 'keydown';
		// Else Alt alone goes to the browser's own menu.
		if (over) event.preventDefault();
	}
</script>

<svelte:window
	onpointermove={pointermove}
	onkeydown={key}
	onkeyup={key}
	onblur={() => (held = false)}
/>
{#if piece && canRead(piece)}
	<div
		class="peek"
		data-right={over?.left || undefined}
		style:--ratio={ratioOf(piece)}
		aria-hidden="true"
		data-testid="card-peek"
	>
		<PieceFace piece={{ ...piece, count: 1 }} />
	</div>
{/if}

<style>
	.peek {
		--piece-width: min(40vw, 80dvh * var(--ratio));
		position: fixed;
		z-index: var(--z-popover);
		inset-block-start: 50%;
		inset-inline-start: var(--space-5);
		translate: 0 -50%;
		width: var(--piece-width);
		aspect-ratio: var(--ratio);
		pointer-events: none;
	}
	.peek[data-right] {
		inset-inline: auto var(--space-5);
	}
</style>
