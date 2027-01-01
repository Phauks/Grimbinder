<script lang="ts" module>
	import { printPage } from '#lib/ui/print/PrintRoot.svelte';
	import { PAPER_MM, type PageSize } from '#lib/features/player/player-settings.svelte.ts';

	/** Prints the `CardPage`s in the `PrintRoot`, each on a sheet of its own. */
	export const printCards = (title: string, paper: PageSize): Promise<void> =>
		printPage({ title, page: `size: ${paper === 'a4' ? 'A4' : 'letter'}; margin: 0;` });
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import { CARD_MM, cardSheet } from '#lib/core/promo/card-sheet.ts';
	import type { CardSize } from '#lib/core/promo/promo.ts';

	/** One sheet of cards, as it looks beside the choices or, with `printed`, at its true size. */
	interface Props {
		paper: PageSize;
		size: CardSize;
		printed?: boolean;
		/** How many are on it; all that fit, unless there are fewer. */
		count: number;
		children: Snippet;
	}
	let { paper, size, printed = false, count, children }: Props = $props();
	const [width, height] = $derived(PAPER_MM[paper]);
	const columns = $derived(Math.min(count, cardSheet(size, PAPER_MM[paper]).columns));
</script>

<div
	class="page"
	class:printed
	style:--paper-width="{width}mm"
	style:--paper-height="{height}mm"
	style:aspect-ratio="{width} / {height}"
	style:grid-template-columns="repeat({columns}, {(CARD_MM[size][0] / width) * 100}%)"
	data-testid="card-page"
>
	{@render children()}
</div>

<style>
	.page {
		display: grid;
		place-content: center;
		box-sizing: border-box;
		width: 100%;
		overflow: hidden;
		background: var(--print-paper);
	}
	/* Where to cut, also between two dark cards. */
	.page > :global(*) {
		outline: 0.05em dashed var(--print-muted);
	}
	/* The paper itself, a hair shorter so that nothing runs on to a page of its own. */
	.printed {
		width: var(--paper-width);
		height: calc(var(--paper-height) - 1mm);
		break-after: page;
		break-inside: avoid;
	}
	.printed:last-child {
		break-after: auto;
	}
</style>
