<script lang="ts">
	import type { OwnPiece, ShownPiece } from '#lib/core/open-table/pieces.ts';
	import type { Attachment } from 'svelte/attachments';
	import PieceFace from './PieceFace.svelte';
	import { cornersOf, ratioOf } from './piece-look.ts';
	import { pieceName } from './piece-words.ts';

	/** One card among many to press, as wide as its host says (`--piece-width`). */
	interface Props {
		card: ShownPiece | OwnPiece;
		/** Whether it is the one chosen, where one is. */
		chosen?: boolean;
		attach?: Attachment<HTMLElement>;
		onclick: () => void;
	}
	let { card, chosen, attach, onclick }: Props = $props();
	// Of a pile only the card on top is meant.
	const one = $derived({ ...card, count: 1 });
</script>

<button
	type="button"
	data-shape={cornersOf(card)}
	style:--ratio={ratioOf(card)}
	aria-pressed={chosen}
	aria-label={pieceName(one)}
	{@attach attach}
	{onclick}><PieceFace piece={one} /></button
>

<style>
	button {
		flex: none;
		display: block;
		width: var(--piece-width);
		min-width: 0;
		min-height: 0;
		aspect-ratio: var(--ratio);
		padding: 0;
		border: 0;
		border-radius: calc(var(--piece-width) * 0.08);
		background: none;
		font: inherit;
		/* A game can have thousands, each with its picture to load. */
		content-visibility: auto;
	}
	button[data-shape='token'] {
		border-radius: 50%;
	}
	button[aria-pressed='true'] {
		outline: calc(0.2 * var(--u)) solid var(--accent);
	}
</style>
