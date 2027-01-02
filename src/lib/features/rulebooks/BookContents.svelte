<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import type { PdfBox } from '#lib/ui/pdf/pdf-box.ts';
	import PdfPage from '#lib/ui/pdf/PdfPage.svelte';
	import type { OpenBook } from './rule-shelf.svelte.ts';

	/** Every page of a rulebook, small, to turn to one. */
	interface Props {
		book: OpenBook;
		pdf: PdfBox;
		ongo: () => void;
	}
	let { book, pdf, ongo }: Props = $props();
	let box = $state<HTMLElement>();

	$effect(() => {
		box?.children[book.page - 1]?.scrollIntoView({ block: 'nearest' });
	});
</script>

<div class="grid" bind:this={box} {@attach moreGlow} data-testid="rulebook-contents">
	{#each pdf.pages, at (at)}
		<button
			type="button"
			aria-label={t('rulebooks.pageNumber', { page: at + 1 })}
			aria-current={book.page === at + 1 ? 'page' : undefined}
			onclick={() => {
				book.go(at + 1);
				ongo();
			}}
		>
			<span class="small"><PdfPage {pdf} number={at + 1} root={box} /></span>
			{at + 1}
		</button>
	{/each}
</div>

<style>
	.grid {
		display: grid;
		flex: 1;
		grid-template-columns: repeat(auto-fill, minmax(6.5rem, 1fr));
		grid-auto-rows: max-content;
		gap: var(--space-3);
		min-block-size: 0;
		padding: var(--space-2);
		overflow-y: auto;
	}
	button {
		display: grid;
		gap: var(--space-1);
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		font-variant-numeric: tabular-nums;
		cursor: pointer;
	}
	[aria-current] {
		font-weight: 700;
	}
	.small {
		display: block;
	}
	[aria-current] .small,
	button:hover .small {
		outline: 0.1875rem solid var(--accent);
	}
	button:hover:not([aria-current]) .small {
		outline-color: var(--border);
	}
</style>
