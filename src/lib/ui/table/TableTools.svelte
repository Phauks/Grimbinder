<!--
	A table's tools, at the end of its header (Trevor, 2026-12-23, "Open lines"): one Filters
	button for every column's filter and the column list, in place of a funnel in each header.
	With `sortable` (a narrow table whose columns have no headers of their own) the sorted
	column's name comes first, and opens the list of columns to sort by.
-->
<script lang="ts" generics="T, K extends string">
	import type { Snippet } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Popover from '#lib/ui/primitives/Popover.svelte';
	import { EMPTY, isActive, type ColumnFilter } from '#lib/ui/table/column-filter.ts';
	import BuiltFilter from '#lib/ui/table/BuiltFilter.svelte';
	import FilterOptions from '#lib/ui/table/FilterOptions.svelte';
	import type { DataSort } from '#lib/ui/table/DataTable.svelte';
	import type { DataColumn } from '#lib/ui/table/data-column.ts';

	interface Props {
		/** Every column, hidden ones too. */
		columns: readonly DataColumn<K, T>[];
		/** Columns shown now. */
		shown: readonly DataColumn<K, T>[];
		/** Columns that can't be hidden. */
		keeps: (column: DataColumn<K, T>) => boolean;
		onshow: (column: K, show: boolean) => void;
		/** Offers the column list. */
		picker: boolean;
		/** Shown columns with a filter. */
		filterable: readonly DataColumn<K, T>[];
		/** The rows before filtering, for the filters built from their values. */
		rows: readonly T[];
		filters: Partial<Record<K, ColumnFilter>>;
		onfilter: (column: K, filter: ColumnFilter | undefined) => void;
		/** Columns' own filters. */
		filter?: Snippet<[DataColumn<K, T>, () => void]>;
		/** The label for an empty value. */
		empty: string;
		/** The header row has no column headers: say what the rows are sorted by. */
		bar: boolean;
		/** With `bar`: the name shown when nothing sorts. */
		lead?: string;
		sort?: DataSort<K>;
		onSort?: (column: K) => void;
	}

	let {
		columns,
		shown,
		keeps,
		onshow,
		picker,
		filterable,
		rows,
		filters,
		onfilter,
		filter,
		empty,
		bar,
		lead,
		sort,
		onSort
	}: Props = $props();

	const COLUMNS = Symbol('columns');

	let open = $state(false);
	let button = $state<HTMLElement>();
	/** The column whose filter shows, the column list, or neither: the list of filters. */
	let page = $state.raw<K | typeof COLUMNS>();
	/** The row to focus again on the way back. */
	let from = $state.raw<K | typeof COLUMNS>();

	let sortOpen = $state(false);
	let sortButton = $state<HTMLElement>();

	const isSet = (column: DataColumn<K, T>) =>
		column.filterable ? !!column.filtered : isActive(filters[column.id]);
	const count = $derived(filterable.filter(isSet).length);
	const someHidden = $derived(shown.length < columns.length);
	const label = $derived(
		count > 0
			? t('table.filtersSet', { label: t('table.filters'), count })
			: someHidden
				? t('table.filtersHidden', { label: t('table.filters') })
				: t('table.filters')
	);
	const column = $derived(filterable.find((c) => c.id === page));
	const title = $derived(
		page === COLUMNS
			? t('table.columns')
			: column
				? t('table.filterColumn', { column: column.label })
				: t('table.filters')
	);
	const sortable = $derived(shown.filter((c) => c.sortable));
	const sorted = $derived(sortable.find((c) => c.id === sort?.column));

	/** What a column's filter keeps, in a few words. */
	function summary(of: DataColumn<K, T>): string {
		const current = filters[of.id];
		if (!isSet(of)) return t('table.any');
		if (of.filterable || !current) return t('table.set');
		switch (current.kind) {
			case 'text':
				return current.text.trim();
			case 'pick':
				return current.values.map((v) => (v === EMPTY ? empty : v)).join(', ');
			case 'range': {
				const { min, max } = current;
				if (min !== undefined && max !== undefined) return t('table.between', { min, max });
				return min !== undefined
					? t('table.atLeast', { min })
					: t('table.atMost', { max: max ?? '' });
			}
		}
	}

	function show(next: K | typeof COLUMNS | undefined) {
		from = page;
		page = next;
	}
	const close = () => (open = false);
</script>

{#snippet row(id: K | typeof COLUMNS, name: string, value: string, set: boolean)}
	<li>
		<button
			type="button"
			class="row"
			onclick={() => show(id)}
			{@attach (element) => {
				if (from === id) element.focus();
			}}
		>
			<span>{name}</span>
			<span class="value" class:set>{value}</span>
			<Icon name="forward" />
		</button>
	</li>
{/snippet}

<div class="tools" class:bar>
	{#if bar}
		{#if sortable.length > 0}
			<button
				type="button"
				class="tool sort-by"
				aria-haspopup="dialog"
				aria-label={!sorted
					? t('table.sortBy')
					: sort?.direction === 'ascending'
						? t('table.sortedUp', { column: sorted.label })
						: t('table.sortedDown', { column: sorted.label })}
				bind:this={sortButton}
				onclick={() => (sortOpen = true)}
			>
				<span class="word">{sorted?.label ?? t('table.sort')}</span>
				<Icon
					name={!sorted
						? 'sort'
						: sort?.direction === 'ascending'
							? 'sortAscending'
							: 'sortDescending'}
				/>
			</button>
		{:else}
			<span class="word" aria-hidden="true">{lead}</span>
		{/if}
	{/if}
	{#if picker || filterable.length > 0}
		<button
			type="button"
			class="tool filters"
			class:on={count > 0 || someHidden}
			aria-haspopup="dialog"
			aria-label={label}
			title={label}
			bind:this={button}
			onclick={() => {
				page = undefined;
				from = undefined;
				open = true;
			}}
		>
			<Icon name="columns" />
			{#if bar}<span>{t('table.filters')}</span>{/if}
		</button>
	{/if}
</div>

<Popover bind:open anchor={button} {title} onback={page ? () => show(undefined) : undefined}>
	{#if page === COLUMNS}
		<FilterOptions
			legend={t('table.columns')}
			hideLegend
			options={columns.map((c) => ({ value: c.id, label: c.label, disabled: keeps(c) }))}
			values={shown.map((c) => c.id)}
			ontoggle={(id, on) => onshow(id as K, on)}
		/>
	{:else if column?.filterable && filter}
		{@render filter(column, close)}
	{:else if column}
		<BuiltFilter
			label={column.label}
			values={column.value ? rows.map(column.value) : []}
			current={filters[column.id]}
			kind={column.filterKind}
			{empty}
			onchange={(value) => onfilter(column.id, value)}
			{close}
		/>
	{:else}
		<ul class="rows">
			{#each filterable as c (c.id)}
				{@render row(c.id, c.label, summary(c), isSet(c))}
			{/each}
			{#if picker}
				{@render row(
					COLUMNS,
					t('table.columns'),
					someHidden
						? t('table.columnsShown', { shown: shown.length, total: columns.length })
						: t('table.columnsAll'),
					someHidden
				)}
			{/if}
		</ul>
	{/if}
</Popover>

<!-- Stays open, so a second tap on the same column turns the order round. -->
<Popover bind:open={sortOpen} anchor={sortButton} title={t('table.sortBy')}>
	<ul class="rows">
		{#each sortable as c (c.id)}
			{@const on = c.id === sort?.column}
			<li>
				<button type="button" class="row" aria-pressed={on} onclick={() => onSort?.(c.id)}>
					<span class:chosen={on}>{c.label}</span>
					{#if on}
						<span class="arrow"
							><Icon
								name={sort?.direction === 'ascending' ? 'sortAscending' : 'sortDescending'}
							/></span
						>
					{/if}
				</button>
			</li>
		{/each}
	</ul>
</Popover>

<style>
	.tools {
		display: flex;
		justify-content: flex-end;
	}
	.bar {
		align-items: center;
		justify-content: space-between;
		width: 100%;
		min-height: var(--tap-target);
		font-size: 0.875rem;
		color: var(--on-surface-muted);
	}
	.tool {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.4em;
		min-width: var(--tap-target);
		min-height: var(--tap-target);
		padding: 0;
		border: 0;
		border-radius: var(--radius-sm);
		background-color: transparent;
		color: var(--on-surface-muted);
		font: inherit;
		font-size: 0.875rem;
		white-space: nowrap;
		cursor: pointer;
		--icon-size: calc(1.15 * var(--u));
	}
	.bar .filters {
		margin-inline-start: auto;
		justify-content: flex-end;
	}
	.sort-by {
		justify-content: flex-start;
		min-width: 0;
		color: var(--on-surface);
		font-weight: 600;
	}
	.sort-by :global(.icon) {
		color: var(--heading);
	}
	.tool:hover,
	.filters.on {
		color: var(--heading);
	}
	.filters.on {
		font-weight: 700;
	}
	.word {
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.rows {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li + li {
		border-top: 1px solid var(--row-line);
	}
	.row {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		width: 100%;
		min-height: var(--tap-target);
		padding: 0;
		border: 0;
		background-color: transparent;
		color: inherit;
		font: inherit;
		text-align: start;
		cursor: pointer;
		--icon-size: 1em;
	}
	.value,
	.arrow {
		margin-inline-start: auto;
	}
	.value {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: var(--on-surface-muted);
	}
	.set,
	.chosen {
		color: var(--on-surface);
		font-weight: 600;
	}
	.arrow {
		color: var(--heading);
	}
</style>
