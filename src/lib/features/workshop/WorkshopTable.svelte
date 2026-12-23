<script lang="ts">
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import {
		chartItems,
		itemsOfAge,
		type WorkshopAge,
		type WorkshopChart
	} from '#lib/core/workshop/workshop-charts.ts';
	import {
		DEFAULT_SORT,
		filterItems,
		itemGame,
		nextWorkshopSort,
		sortItems,
		type WorkshopFilter,
		type WorkshopSort,
		type WorkshopSortColumn
	} from '#lib/core/workshop/workshop-search.ts';
	import type { WorkshopItem } from '#lib/core/workshop/workshop.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import DataTable, { type DataColumn, type DataSort } from '#lib/ui/table/DataTable.svelte';
	import { priceText } from './sales/sales-text.ts';
	import { workshopList } from './workshop-list.svelte.ts';
	import { countText, gameName, kindIcon, playersText, sinceText } from './workshop-text.ts';

	/**
	 * Search's Workshop table (Trevor, 2026-12-17, layout A): one lead column, the name over a
	 * muted kind, game and author line, then short numbers only, so no cell wraps. A phone keeps
	 * Players and Downloads under the name. The search
	 * box and the Kind, Game and Tags drop-downs above it narrow it; a row opens the item's own
	 * page.
	 */
	interface Props {
		filter: WorkshopFilter;
		/**
		 * Other items to list in place of Search's (My items, 2026-12-19), with how their loading
		 * went; Search's own list when left out.
		 */
		source?: Pick<typeof workshopList, 'items' | 'status' | 'error'>;
		/** Ranks the items as this chart does (Charts, Categories) until a header is tapped. */
		chart?: WorkshopChart;
		/** Keeps the items that have been in the Workshop this long, whatever ranks them. */
		age?: WorkshopAge;
	}
	let { filter, source, chart, age = 'any' }: Props = $props();
	const list = $derived(source ?? workshopList);

	/** The header tapped, or undefined for the order the list starts in; another chart starts over. */
	let picked = $derived.by<WorkshopSort | undefined>(() => {
		void chart;
		return undefined;
	});
	const sort = $derived(picked ?? (chart ? undefined : DEFAULT_SORT));

	onMount(() => {
		// The games' names come from Search's list, so it loads for other items too.
		void workshopList.load();
	});

	const name = (game: string | undefined) => gameName(game, workshopList.games);
	const matches = $derived(itemsOfAge(filterItems(list.items, filter, name), age, Date.now()));
	const ranked = $derived(chart ? chartItems(matches, chart) : matches);
	const rows = $derived(sort ? sortItems(ranked, sort) : ranked);

	/**
	 * "Game mode · Blood on the Clocktower · jonah"; a game leaves out its game, a collection
	 * adds how many characters it holds, and one that isn't free what it costs.
	 */
	function line(item: WorkshopItem): string {
		const parts = [t(`workshop.kind.${item.kind}`)];
		if (item.kind !== 'game') parts.push(name(itemGame(item)));
		if (item.count !== undefined) parts.push(countText(item.kind, item.count));
		if (item.price !== undefined) parts.push(priceText(item.price));
		return [...parts, item.author].join(' · ');
	}

	const columns = $derived<DataColumn<WorkshopSortColumn, WorkshopItem>[]>([
		{
			id: 'name',
			label: t('workshop.column.name'),
			rowHeader: true,
			sortable: true,
			flush: true,
			noFilter: t('workshop.column.nameFilter')
		},
		{
			id: 'players',
			label: t('workshop.fact.players'),
			sortable: true,
			flush: true,
			width: '9rem',
			secondLine: true,
			value: (i) => playersText(i)
		},
		{
			id: 'downloads',
			label: t('workshop.fact.downloads'),
			sortable: true,
			flush: true,
			align: 'end',
			width: '10.5rem',
			secondLine: true,
			value: (i) => i.downloads
		},
		{
			id: 'favourites',
			label: t('workshop.fact.favourites'),
			sortable: true,
			flush: true,
			align: 'end',
			width: '10.5rem',
			wider: true,
			value: (i) => i.favourites
		},
		{
			id: 'updated',
			label: t('workshop.column.updated'),
			sortable: true,
			flush: true,
			width: '10rem',
			wider: true,
			value: (i) => i.updated
		}
	]);

	const tableSort = $derived<DataSort<WorkshopSortColumn> | undefined>(
		sort && {
			column: sort.column,
			direction: sort.descending ? 'descending' : 'ascending'
		}
	);

	const empty = $derived(
		list.status === 'failed'
			? list.error
			: list.status === 'ready'
				? t('common.none')
				: t('workshop.loading')
	);
</script>

<div class="workshop">
	<DataTable
		label={t('workshop.table')}
		{columns}
		{rows}
		key={(i) => i.id}
		sort={tableSort}
		onSort={(column) => (picked = nextWorkshopSort(sort, column))}
		narrow="hide"
		fit="container"
		hideKey="workshop"
		pageSize={50}
		{empty}
		testid="workshop-table"
	>
		{#snippet cell(item, column)}
			<!-- Every cell opens the item's page, so a tap anywhere on the row does; only the
			     name is in the tab order. -->
			<a
				class="open"
				class:end={column.align === 'end'}
				href={resolve('/workshop/[id]', { id: item.id })}
				tabindex={column.id === 'name' ? undefined : -1}
			>
				{#if column.id === 'name'}
					<span class="lead">
						<span class="icon"><Icon name={kindIcon(item.kind)} /></span>
						<span class="name">{item.name}</span>
						<span class="line">{line(item)}</span>
					</span>
				{:else if column.id === 'players'}
					{playersText(item)}
				{:else if column.id === 'downloads'}
					<span class="num">{intl.number(item.downloads)}</span>
				{:else if column.id === 'favourites'}
					<span class="num">{intl.number(item.favourites)}</span>
				{:else}
					{sinceText(item.updated)}
				{/if}
			</a>
		{/snippet}
	</DataTable>
</div>

<style>
	.open {
		display: flex;
		align-items: center;
		width: 100%;
		height: 100%;
		min-height: var(--tap-target);
		padding: var(--space-2);
		color: inherit;
		text-decoration: none;
		white-space: nowrap;
	}
	.open.end {
		justify-content: flex-end;
	}
	:global([data-testid='workshop-table'] tr:has(.open:hover)) {
		background: var(--surface-hover);
	}
	.lead {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		column-gap: var(--space-3);
		align-items: center;
		min-width: 0;
		width: 100%;
	}
	.icon {
		grid-row: span 2;
		font-size: 1.4em;
		color: var(--heading);
	}
	.name {
		color: var(--heading);
		letter-spacing: 0.04em;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.line {
		color: var(--on-surface-muted);
		font-size: 0.9em;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.num {
		font-variant-numeric: tabular-nums;
	}
</style>
