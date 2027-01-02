<script lang="ts">
	import type { ShownPage, TableBook } from '#lib/core/open-table/books.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Meter from '#lib/ui/primitives/Meter.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import SearchField from '#lib/ui/primitives/SearchField.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import Spinner from '#lib/ui/primitives/Spinner.svelte';
	import BookContents from './BookContents.svelte';
	import BookPages from './BookPages.svelte';
	import BookSearch from './BookSearch.svelte';
	import { bookName, type RuleShelf } from './rule-shelf.svelte.ts';
	import { LEAST_ZOOM, MOST_ZOOM, ZOOM_STEP } from './zoom.ts';

	/**
	 * A game's rulebooks beside it (plan M262; Trevor, 2027-01-01: "Let's look into adding PDF
	 * functionality support to the app"), one at a time: its pages, a search, and every page small.
	 */
	interface Props {
		shelf: RuleShelf;
		books: readonly TableBook[];
		/** It is in a column that can be made wider (Trevor, 2027-01-01: "Allow for wide or narrow"). */
		beside: boolean;
		/** Opens where books are added, for who may. */
		onadd?: () => void;
		/** The page the host shows everyone now, and for the host, shows another or none. */
		shown?: ShownPage;
		onshow?: (shown: ShownPage | null) => void;
	}
	let { shelf, books, beside, onadd, shown, onshow }: Props = $props();

	// The one that was read, or the first; one that was taken away is closed.
	$effect(() => {
		const same = books.find(({ id }) => id === shelf.open?.book.id);
		shelf.read(same ?? books[0]);
	});
	const book = $derived(shelf.open);
	const pdf = $derived(book?.pdf);
	const count = $derived(pdf?.pages.length ?? 1);
	const name = $derived(book ? bookName(books, book.book) : '');
	const stop = $derived(book?.stop);
	const turn = (view: typeof shelf.view) => (shelf.view = shelf.view === view ? 'read' : view);
	const here = $derived(!!book && shown?.book === book.book.id && shown.page === book.page);
	const show = () => book && onshow?.(here ? null : { book: book.book.id, page: book.page });
	function closeSearch() {
		shelf.query = '';
		shelf.view = 'read';
	}
</script>

<div class="rules" data-testid="rulebook">
	{#if !book}
		<div class="instead">
			<NoneState icon="glossary" text={t('rulebooks.none')} fill />
			{#if onadd}<Button icon="add" onclick={onadd}>{t('rulebooks.add')}</Button>{/if}
		</div>
	{:else}
		<div class="head">
			{#if shelf.view === 'search'}
				<SearchField
					label={t('rulebooks.search')}
					placeholder={t('rulebooks.search')}
					bind:value={shelf.query}
					onclose={closeSearch}
					testid="rulebook-search"
				/>
			{:else}
				<div class="name">
					{#if books.length > 1}
						<Select
							label={t('rulebooks.list')}
							hideLabel
							value={book.book.id}
							options={books.map((each) => ({ value: each.id, label: bookName(books, each) }))}
							onChange={(id) => shelf.read(books.find((each) => each.id === id))}
							testid="rulebook-pick"
						/>
					{:else}<h3>{name}</h3>{/if}
				</div>
				{#if onshow}<span class="narrow"
						><IconButton
							icon="show"
							label={t('rulebooks.show')}
							disabled={!pdf}
							aria-pressed={here}
							onclick={show}
						/></span
					>{/if}
				<IconButton
					icon="search"
					label={t('rulebooks.search')}
					disabled={!pdf}
					onclick={() => turn('search')}
				/>
			{/if}
			<IconButton
				icon="pages"
				label={t('rulebooks.pages')}
				disabled={!pdf}
				aria-pressed={shelf.view === 'pages'}
				onclick={() => turn('pages')}
			/>
			{#if beside}<IconButton
					icon={shelf.wide ? 'paneBeside' : 'paneFullWidth'}
					label={t(shelf.wide ? 'rulebooks.narrow' : 'rulebooks.wide')}
					onclick={() => (shelf.wide = !shelf.wide)}
					data-testid="rulebook-wide"
				/>{/if}
		</div>
		{#if stop}
			<div class="instead" role="status">
				<NoneState
					icon="glossary"
					text={stop.why === 'big'
						? t('rulebooks.big', { megabytes: stop.megabytes })
						: t(`rulebooks.stop.${stop.why}`)}
					fill
				/>
				<div class="ways">
					{#if stop.why === 'big'}
						<Button icon="glossary" onclick={() => void book.load(true)}
							>{t('rulebooks.bigRead')}</Button
						>
					{:else if stop.why !== 'locked'}
						<Button icon="refresh" variant="quiet" onclick={() => void book.load()}
							>{t('rulebooks.again')}</Button
						>
					{/if}
					{#if stop.why !== 'offline' && book.book.link}
						<Button icon="openItem" variant="quiet" href={book.book.link as `https://${string}`}
							>{t('rulebooks.newTab')}</Button
						>
					{/if}
					{#if stop.why === 'blocked' && onadd}
						<Button icon="uploadFile" variant="quiet" onclick={onadd}>{t('rulebooks.share')}</Button
						>
					{/if}
				</div>
			</div>
		{:else if !pdf}
			<div class="loading" role="status">
				<Spinner />
				<span>{t('rulebooks.loading')}</span>
				<Meter have={book.share} of={1} />
			</div>
		{:else if shelf.view === 'search'}
			<BookSearch {book} {pdf} query={shelf.query} ongo={() => (shelf.view = 'read')} />
		{:else if shelf.view === 'pages'}
			<BookContents {book} {pdf} ongo={() => (shelf.view = 'read')} />
		{:else}
			<BookPages {book} {pdf} {name} query={shelf.query} />
			<div class="foot">
				<IconButton
					icon="back"
					label={t('rulebooks.before')}
					disabled={book.page <= 1}
					onclick={() => book.go(book.page - 1)}
				/>
				<NumberSelect
					label={t('rulebooks.page')}
					hideLabel
					min={1}
					max={count}
					value={book.page}
					format={(page) => t('rulebooks.pageOf', { page, count })}
					onchange={(page) => book.go(page)}
					testid="rulebook-page"
				/>
				<IconButton
					icon="forward"
					label={t('rulebooks.after')}
					disabled={book.page >= count}
					onclick={() => book.go(book.page + 1)}
				/>
				<span class="gap"></span>
				<IconButton
					icon="zoomOut"
					label={t('rulebooks.zoomOut')}
					disabled={book.zoom <= LEAST_ZOOM}
					onclick={() => (book.zoom = Math.max(LEAST_ZOOM, book.zoom / ZOOM_STEP))}
				/>
				<IconButton
					icon="zoomIn"
					label={t('rulebooks.zoomIn')}
					disabled={book.zoom >= MOST_ZOOM}
					onclick={() => (book.zoom = Math.min(MOST_ZOOM, book.zoom * ZOOM_STEP))}
				/>
				{#if onshow}<span class="broad"
						><Button icon="show" variant="quiet" aria-pressed={here} onclick={show}
							>{t('rulebooks.show')}</Button
						></span
					>{/if}
			</div>
		{/if}
	{/if}
</div>

<style>
	.rules {
		display: flex;
		flex-direction: column;
		block-size: 100%;
		min-block-size: 0;
		container: rules / inline-size;
	}
	/* Where a page is as wide as paper there is room for the word. */
	.broad {
		display: none;
	}
	@container rules (min-width: 34rem) {
		.broad {
			display: block;
		}
		.narrow {
			display: none;
		}
	}
	.head,
	.foot {
		display: flex;
		flex: none;
		align-items: center;
		gap: var(--space-1);
		padding: var(--space-2);
	}
	.head > :global(.search-field),
	.name {
		flex: 1;
		min-inline-size: 0;
	}
	h3 {
		overflow: hidden;
		margin: 0;
		font-size: 1rem;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.foot {
		border-block-start: 1px solid var(--border);
	}
	.gap {
		flex: 1;
	}
	.instead,
	.loading {
		display: grid;
		flex: 1;
		min-block-size: 0;
		padding: var(--space-3);
	}
	.instead {
		grid-template-rows: 1fr auto;
		gap: var(--space-3);
	}
	.ways {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
	.ways > :global(*) {
		flex: 1 0 auto;
	}
	.loading {
		align-content: center;
		justify-items: center;
		gap: var(--space-2);
		--icon-size: 2rem;
	}
	.loading > :global(.meter) {
		inline-size: min(100%, 12rem);
	}
</style>
