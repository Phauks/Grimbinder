<script lang="ts">
	import { around, findWords } from '#lib/core/rulebooks/page-text.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import type { PdfBox } from '#lib/ui/pdf/pdf-box.ts';
	import type { OpenBook } from './rule-shelf.svelte.ts';

	/** Where the words are in a rulebook, a line for each place, with its page where that is new. */
	interface Props {
		book: OpenBook;
		pdf: PdfBox;
		query: string;
		ongo: () => void;
	}
	let { book, pdf, query, ongo }: Props = $props();

	/** One letter is on every line, and no one reads this many lines. */
	const LEAST_LETTERS = 2;
	const MOST_LINES = 200;

	$effect(() => void book.readWords());
	const lines = $derived(
		query.trim().length < LEAST_LETTERS
			? []
			: book.texts
					.flatMap(({ text }, at) =>
						findWords(text, query).map((hit) => ({ page: at + 1, hit, words: around(text, hit) }))
					)
					.slice(0, MOST_LINES)
	);
	const read = $derived(book.texts.length);
	const none = $derived.by(() => {
		const count = pdf.pages.length;
		if (read < count) return t('rulebooks.reading', { page: read + 1, count });
		if (!book.texts.some(({ text }) => text.trim())) return t('rulebooks.scan');
		return t(query.trim().length < LEAST_LETTERS ? 'rulebooks.search' : 'rulebooks.notFound');
	});

	async function go(page: number, from: number) {
		// The run of words the hit starts in says how far down its page it is.
		const run = book.texts[page - 1].starts.findLastIndex((start) => start <= from);
		const words = (await pdf.words(page))[run];
		const { width, height } = pdf.pages[page - 1];
		/** Some of the page over it stays in view. */
		const OVER = 0.12;
		book.go(page, Math.max(0, ((words?.y ?? 0) * width) / height - OVER));
		ongo();
	}
</script>

{#if lines.length}
	<ol {@attach moreGlow} data-testid="rulebook-found">
		{#each lines as { page, hit, words }, at (`${page}:${hit.from}`)}
			{@const first = lines[at - 1]?.page !== page}
			<li class:first>
				<button type="button" onclick={() => void go(page, hit.from)}>
					<span class="page" class:again={!first}>{page}</span>
					<span>{words.before}<mark>{words.hit}</mark>{words.after}</span>
				</button>
			</li>
		{/each}
	</ol>
{:else}<NoneState icon="search" text={none} fill />{/if}

<style>
	ol {
		flex: 1;
		min-block-size: 0;
		margin: 0;
		padding: 0 var(--space-2);
		overflow-y: auto;
		list-style: none;
	}
	li.first:not(:first-child) {
		border-block-start: 1px solid var(--border);
	}
	button {
		display: grid;
		grid-template-columns: 2.5rem 1fr;
		gap: var(--space-2);
		inline-size: 100%;
		min-block-size: var(--tap-target);
		padding: var(--space-2) var(--space-1);
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-align: start;
		cursor: pointer;
	}
	button:hover {
		background: var(--surface-hover);
	}
	.page {
		font-weight: 700;
		font-variant-numeric: tabular-nums;
		text-align: end;
	}
	/* Said to a screen reader for every line, and seen once for each page. */
	.again {
		opacity: 0;
	}
	mark {
		border-radius: var(--radius-sm);
		background: var(--accent-wash);
		color: inherit;
		font-weight: 700;
	}
</style>
