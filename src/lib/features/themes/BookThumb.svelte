<script lang="ts">
	import type { BookLook, OwnBookColors } from '#lib/core/themes/book-looks.ts';
	import { lookOf, styleOf } from '#lib/ui/themes/ledger/theme.ts';

	/** A look of the book as a small picture: its cover, a page of lines and its ribbons. */
	interface Props {
		look: BookLook;
		/** The colours changed in it. */
		colors: OwnBookColors;
	}
	let { look, colors }: Props = $props();
	const made = $derived(lookOf(look, colors));
</script>

<span class="cover" style={styleOf(made.page, made.book)} aria-hidden="true">
	<span class="ribbons"><i></i><i></i><i></i><i></i></span>
	<span class="page"><b></b><s></s><s></s><s></s></span>
</span>

<style>
	.cover {
		position: relative;
		display: block;
		box-sizing: border-box;
		width: 100%;
		aspect-ratio: 4 / 3;
		margin-bottom: var(--space-1);
		padding: 7% 17% 7% 6%;
		border-radius: calc(0.35 * var(--u));
		background: var(--leather-grain) 0 0 / calc(7 * var(--u)) var(--book-cover);
		background-blend-mode: overlay;
		box-shadow:
			inset 0 0 0 calc(0.07 * var(--u)) var(--leather-gold),
			0 calc(0.1 * var(--u)) calc(0.3 * var(--u)) var(--book-shade);
	}
	.page {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: 9%;
		box-sizing: border-box;
		height: 100%;
		padding: 11% 12%;
		border-radius: calc(0.12 * var(--u));
		background: var(--surface);
		box-shadow:
			inset 0 0 calc(0.3 * var(--u)) var(--book-wear),
			calc(0.1 * var(--u)) calc(0.08 * var(--u)) 0 var(--book-leaf);
	}
	.page b {
		width: 58%;
		height: 15%;
		background: var(--heading);
	}
	.page s {
		height: 7%;
		background: var(--on-surface-muted);
		opacity: 0.55;
	}
	.page s:last-child {
		width: 70%;
	}
	.ribbons {
		position: absolute;
		inset: 12% 2% 12% auto;
		display: grid;
		gap: 7%;
		width: 19%;
	}
	.ribbons i {
		background: var(--book-tab-1);
		box-shadow: inset 0 0 0 0.04rem var(--book-rim);
		clip-path: polygon(0 0, 100% 0, 76% 50%, 100% 100%, 0 100%);
	}
	.ribbons i:nth-child(3) {
		background: var(--book-tab-2);
	}
	.ribbons i:nth-child(4) {
		background: var(--book-tab-3);
	}
</style>
