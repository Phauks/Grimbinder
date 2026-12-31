<script lang="ts">
	import { resolve } from '$app/paths';
	import { onMount, type ComponentProps } from 'svelte';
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
	import { picturePath } from '#lib/core/workshop/workshop-pictures.ts';
	import type { WorkshopItem } from '#lib/core/workshop/workshop.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Placeholder from '#lib/ui/primitives/Placeholder.svelte';
	import DataTable, { type DataSort } from '#lib/ui/table/DataTable.svelte';
	import type { DataColumn } from '#lib/ui/table/data-column.ts';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import LibrarySwitch from './LibrarySwitch.svelte';
	import { libraryVersion } from './workshop-library.svelte.ts';
	import { workshopList } from './workshop-list.svelte.ts';
	import { gameName } from './workshop-names.ts';
	import { countText, kindIcon, playersText, sinceText } from './workshop-text.ts';

	/**
	 * Search's Workshop table (Trevor, 2026-12-17, layout A; 2026-12-23, open lines): one lead
	 * column, the name over what it is and who made it, then its game and short numbers, so no
	 * cell wraps. A phone's row is the lead and Downloads. Its last cell is a +, a check once the
	 * Library has the item, which takes it out again (Trevor, 2026-12-25: "Just a + button"). The
	 * search box and the Kind, Game and Tags drop-downs above it narrow it; a row opens the item's own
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
	/** The game an item is for; nothing for a game itself or a kind that suits every game. */
	const forGame = (item: WorkshopItem) => (item.kind === 'game' ? '' : name(itemGame(item)));
	const matches = $derived(itemsOfAge(filterItems(list.items, filter, name), age, Date.now()));
	const ranked = $derived(chart ? chartItems(matches, chart) : matches);
	const rows = $derived(sort ? sortItems(ranked, sort, forGame) : ranked);

	/** "Script by jonah", with how many characters or cards a collection of them holds. */
	function line(item: WorkshopItem): string {
		const kind = t(`workshop.kind.${item.kind}`);
		const { author } = item;
		return item.count === undefined
			? t('workshop.column.line', { kind, author })
			: t('workshop.column.lineCount', { kind, author, count: countText(item.kind, item.count) });
	}

	let library = $state<LibrarySwitch>();

	const columns = $derived<DataColumn<WorkshopSortColumn | 'library', WorkshopItem>[]>([
		{
			id: 'name',
			width: 'minmax(8rem, 2fr)',
			label: t('workshop.column.name'),
			rowHeader: true,
			sortable: true,
			flush: true,
			noFilter: t('workshop.column.nameFilter')
		},
		{
			id: 'game',
			label: t('workshop.fact.game'),
			sortable: true,
			flush: true,
			wider: true,
			width: 'minmax(7rem, 1.2fr)',
			value: forGame
		},
		{
			id: 'players',
			label: t('workshop.fact.players'),
			sortable: true,
			flush: true,
			align: 'end',
			wide: true,
			width: '4rem',
			value: (i) => playersText(i)
		},
		{
			id: 'downloads',
			label: t('workshop.fact.downloads'),
			sortable: true,
			flush: true,
			align: 'end',
			// On a phone, only as wide as its figure, so the names keep their room beside the +.
			width: 'clamp(3.25rem, 40vw - 6.5rem, 6rem)',
			value: (i) => i.downloads
		},
		{
			id: 'favourites',
			label: t('workshop.fact.favourites'),
			sortable: true,
			flush: true,
			align: 'end',
			width: '5.5rem',
			wider: true,
			value: (i) => i.favourites
		},
		{
			id: 'updated',
			label: t('workshop.column.updated'),
			sortable: true,
			flush: true,
			align: 'end',
			width: '6rem',
			wider: true,
			value: (i) => i.updated
		},
		{
			id: 'library',
			label: t('workshop.inLibrary'),
			hideLabel: true,
			flush: true,
			fixed: true,
			alwaysShown: true,
			underTools: true,
			width: 'var(--tap-target)',
			noFilter: 'the row’s own button'
		}
	]);

	const tableSort = $derived<DataSort<WorkshopSortColumn> | undefined>(
		sort && {
			column: sort.column,
			direction: sort.descending ? 'descending' : 'ascending'
		}
	);

	/** How much of its line each waiting name takes: uneven, as names are. */
	const NAME_WIDTHS = [34, 48, 27, 41, 55, 30, 38];

	const none = $derived<ComponentProps<typeof DataTable>['none']>(
		list.status === 'failed' ? { text: list.error } : { icon: 'library', text: t('none.items') }
	);
</script>

<LibrarySwitch bind:this={library} />
<div class="workshop">
	<DataTable
		label={t('workshop.table')}
		{columns}
		{rows}
		key={(i) => i.id}
		sort={tableSort}
		onSort={(column) => column !== 'library' && (picked = nextWorkshopSort(sort, column))}
		narrow="hide"
		narrowHeader="sort"
		fit="container"
		hideKey="workshop"
		pageSize={50}
		{none}
		waiting={list.status === 'ready' || list.status === 'failed'
			? undefined
			: t('workshop.loading')}
		testid="workshop-table"
	>
		{#snippet waitingCell(column, row)}
			{#if column.id === 'name'}
				<span class="lead">
					<span class="icon"></span>
					<span class="name"><Placeholder width="{NAME_WIDTHS[row % NAME_WIDTHS.length]}%" /></span>
					<span class="line"
						><Placeholder width="{NAME_WIDTHS[(row + 2) % NAME_WIDTHS.length] + 14}%" /></span
					>
				</span>
			{:else if column.id !== 'library'}
				<Placeholder width={column.id === 'game' ? '65%' : '2.5rem'} />
			{/if}
		{/snippet}
		{#snippet cell(item, column)}
			{#if column.id === 'library'}
				{@const has = libraryVersion(item.id) !== undefined}
				<IconButton
					icon={has ? 'check' : 'add'}
					label={t('workshop.hasItem', { name: item.name })}
					title={t(has ? 'workshop.removeItem' : 'workshop.download')}
					aria-pressed={has}
					disabled={library?.busy(item.id)}
					onclick={() => library?.toggle(item)}
				/>
			{:else}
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
							<!-- One box for every row, so names line up with or without a logo. -->
							<span class="icon" class:logo={item.logo}
								>{#if item.logo}<img
										src={picturePath(item.id, item.logo)}
										alt=""
										loading="lazy"
										decoding="async"
										draggable="false"
									/>{:else}<Icon name={kindIcon(item.kind)} />{/if}</span
							>
							<span class="name">{item.name}</span>
							<span class="line">{line(item)}</span>
						</span>
					{:else if column.id === 'game'}
						<span class="cut">{forGame(item)}</span>
					{:else if column.id === 'players'}
						<span class={[!item.players && 'any']}>{playersText(item)}</span>
					{:else if column.id === 'downloads'}
						<span class="num">{intl.number(item.downloads)}</span>
						<!-- A phone's row has this one figure and no headers over it. -->
						<span class="download"><Icon name="download" /></span>
					{:else if column.id === 'favourites'}
						<span class="num">{intl.number(item.favourites)}</span>
					{:else}
						{sinceText(item.updated)}
					{/if}
				</a>
			{/if}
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
		padding: var(--row-pad) 0;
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
		column-gap: calc(0.875 * var(--u));
		align-items: center;
		min-width: 0;
		width: 100%;
	}
	.icon {
		grid-row: span 2;
		display: grid;
		place-items: center;
		width: 4.6rem;
		aspect-ratio: 16 / 9;
		border-radius: var(--radius-sm);
		background: var(--setting-card-background);
		overflow: hidden;
		font-size: 1.3rem;
		color: var(--on-surface-muted);
	}
	.icon.logo {
		background: var(--artwork-ground);
	}
	.icon img {
		width: 100%;
		height: 100%;
		min-height: 0;
		object-fit: contain;
	}
	.name {
		font-weight: 600;
		line-height: calc(1.3 * var(--line-spacing));
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.line {
		color: var(--on-surface-muted);
		font-size: 0.875rem;
		font-weight: var(--text-weight);
		line-height: calc(1.3 * var(--line-spacing));
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.cut {
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.any {
		color: var(--on-surface-muted);
	}
	.num {
		font-variant-numeric: tabular-nums;
	}
	.download {
		display: none;
		margin-inline-start: 0.35em;
		--icon-size: 1em;
		color: var(--on-surface-muted);
	}
	@container data-table (max-width: 40rem) {
		.download {
			display: inline-grid;
		}
		/* A phone's row has room for two lines of each, so names are read whole. */
		.name,
		.line {
			display: -webkit-box;
			-webkit-box-orient: vertical;
			-webkit-line-clamp: 2;
			line-clamp: 2;
			white-space: normal;
			overflow-wrap: anywhere;
		}
	}
</style>
