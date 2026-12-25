<script lang="ts">
	import { periodBars, utcDay, type BarPeriod, type DayValue } from '#lib/core/stats/chart-bars.ts';
	import {
		addedByDay,
		byVersion,
		gained,
		type ItemNumbers,
		type WorkshopNumbers
	} from '#lib/core/workshop/workshop-numbers.ts';
	import { versionLabel } from '#lib/core/workshop/workshop-version.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import BarChart from '#lib/ui/charts/BarChart.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import StatCards from '#lib/ui/layout/StatCards.svelte';
	import WaitingRows from '#lib/ui/layout/WaitingRows.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import DataTable from '#lib/ui/table/DataTable.svelte';
	import type { DataColumn } from '#lib/ui/table/data-column.ts';
	import { fetchNumbers } from './workshop-api.ts';

	/**
	 * A creator's numbers (Trevor, 2026-12-25: "Both" an item's own tab and one page for them all):
	 * new downloads apart from updates, favourites gained, a chart and a table, by version for one
	 * item and by item for all of them. Only counts: nobody who downloaded is ever named.
	 */
	let {
		id
	}: {
		/** The one item whose page this is on; left out for all the account's items. */
		id?: string;
	} = $props();

	let numbers = $state.raw<WorkshopNumbers>();
	let problem = $state('');
	let period = $state<BarPeriod>(30);
	/** The item looked at among all of them; empty for them all. */
	let chosen = $state('');

	$effect(() => {
		fetchNumbers(id)
			.then((found) => (numbers = found))
			.catch((e: unknown) => (problem = errorMessage(e)));
	});

	const today = utcDay(Date.now());
	const periods = [
		{ value: '7', label: t('room.gameHistory.days7') },
		{ value: '30', label: t('room.gameHistory.days30') },
		{ value: '90', label: t('room.gameHistory.days90') },
		{ value: '365', label: t('server.counts.year') },
		{ value: 'all', label: t('room.gameHistory.allTime') }
	];
	const setPeriod = (value: string) =>
		(period = value === 'all' ? 'all' : (Number(value) as BarPeriod));

	/** The one item shown: this page's, or the one chosen. */
	const one = $derived(
		id === undefined ? numbers?.items.find((item) => item.id === chosen) : numbers?.items[0]
	);
	const shown = $derived(one ? [one] : (numbers?.items ?? []));
	const chart = $derived.by(() => {
		const days: DayValue[] = shown.flatMap((item) => addedByDay(item.days));
		return periodBars(days, period, today);
	});
	/** The first day the chart draws, which the figures and tables count from too. */
	const from = $derived(chart.bars[0].from);
	const stats = $derived.by(() => {
		const totals = shown.map((item) => gained(item.days, from));
		const sum = (key: 'added' | 'updates' | 'favourites') =>
			totals.reduce((n, total) => n + total[key], 0);
		const all = shown.reduce((n, item) => n + item.downloads, 0);
		return [
			{ label: t('workshop.numbers.added'), value: intl.number(sum('added')) },
			{ label: t('workshop.numbers.updates'), value: intl.number(sum('updates')) },
			{ label: t('workshop.numbers.favourites'), value: intl.number(sum('favourites')) },
			{ label: t('workshop.numbers.total'), value: intl.number(all) }
		];
	});
	const since = $derived(
		numbers?.since &&
			intl.date(new Date(`${numbers.since}T00:00:00Z`), { dateStyle: 'medium', timeZone: 'UTC' })
	);

	// Every column is a number beside its name, newest or latest changed first.
	const noFilter = 'A creator’s few items or versions, each row only counts.';
	type VersionRow = ReturnType<typeof byVersion>[number];
	type VersionColumn = 'version' | 'added' | 'updates';
	const versionColumns: DataColumn<VersionColumn, VersionRow>[] = [
		{
			id: 'version',
			label: t('workshop.fact.version'),
			rowHeader: true,
			width: 'minmax(0, 40fr)',
			noFilter
		},
		{
			id: 'added',
			label: t('workshop.numbers.addedShort'),
			align: 'end',
			width: 'minmax(4rem, 30fr)',
			noFilter
		},
		{
			id: 'updates',
			label: t('workshop.numbers.updates'),
			align: 'end',
			width: 'minmax(5rem, 30fr)',
			noFilter
		}
	];
	type ItemRow = ItemNumbers & ReturnType<typeof gained>;
	type ItemColumn = 'name' | 'kind' | 'added' | 'updates' | 'favourites' | 'total';
	const itemColumns: DataColumn<ItemColumn, ItemRow>[] = [
		{
			id: 'name',
			label: t('workshop.numbers.item'),
			rowHeader: true,
			width: 'minmax(0, 30fr)',
			noFilter
		},
		{
			id: 'kind',
			label: t('workshop.filter.kind'),
			wide: true,
			width: 'minmax(0, 18fr)',
			noFilter
		},
		{
			id: 'added',
			label: t('workshop.numbers.addedShort'),
			align: 'end',
			width: 'minmax(3.5rem, 13fr)',
			noFilter
		},
		{
			id: 'updates',
			label: t('workshop.numbers.updates'),
			align: 'end',
			width: 'minmax(4.5rem, 13fr)',
			noFilter
		},
		{
			id: 'favourites',
			label: t('workshop.fact.favourites'),
			align: 'end',
			wide: true,
			width: 'minmax(5rem, 13fr)',
			noFilter
		},
		{
			id: 'total',
			label: t('workshop.numbers.totalShort'),
			align: 'end',
			width: 'minmax(4.5rem, 13fr)',
			noFilter
		}
	];
	const itemRows = $derived<ItemRow[]>(
		(numbers?.items ?? []).map((item) => ({ ...item, ...gained(item.days, from) }))
	);
</script>

{#if problem}
	<p role="status">{t('workshop.numbers.failed')}: {problem}</p>
{:else if !numbers}
	<WaitingRows label={t('workshop.loading')} />
{:else if numbers.items.length === 0}
	<NoneState icon="charts" text={t('workshop.numbers.noItems')} />
{:else}
	<div class="numbers" data-testid="workshop-numbers">
		<div class="pickers">
			{#if id === undefined}
				<Select
					label={t('workshop.numbers.item')}
					value={chosen}
					options={[
						{ value: '', label: t('workshop.numbers.all') },
						...numbers.items.map((item) => ({ value: item.id, label: item.name }))
					]}
					onChange={(value) => (chosen = value)}
				/>
			{/if}
			<Select
				label={t('room.gameHistory.period')}
				value={String(period)}
				options={periods}
				onChange={setPeriod}
			/>
		</div>
		<StatCards {stats} testid="workshop-numbers-totals" />
		<BarChart
			label={t('workshop.numbers.chart')}
			bars={chart.bars}
			span={chart.span}
			say={(n) => intl.number(n)}
		/>
		{#if since}<p class="since">{t('workshop.numbers.since', { date: since })}</p>{/if}
		{#if one}
			<PageSection title={t('workshop.numbers.byVersion')}>
				<DataTable
					label={t('workshop.numbers.byVersion')}
					none={{ icon: 'download', text: t('workshop.numbers.none') }}
					columns={versionColumns}
					rows={byVersion(one.days, from)}
					key={(row) => String(row.version)}
					controls={false}
					testid="workshop-numbers-versions"
				>
					{#snippet cell(row, column)}
						{#if column.id === 'version'}{versionLabel(row.version)}
						{:else}{intl.number(row[column.id])}{/if}
					{/snippet}
				</DataTable>
			</PageSection>
		{:else}
			<PageSection title={t('workshop.numbers.byItem')}>
				<DataTable
					label={t('workshop.numbers.byItem')}
					none={{ icon: 'charts', text: t('workshop.numbers.noItems') }}
					columns={itemColumns}
					rows={itemRows}
					key={(row) => row.id}
					controls={false}
					testid="workshop-numbers-items"
				>
					{#snippet cell(row, column)}
						{#if column.id === 'name'}
							<button type="button" class="name" onclick={() => (chosen = row.id)}>
								{row.name}
							</button>
						{:else if column.id === 'kind'}{t(`workshop.kind.${row.kind}`)}
						{:else if column.id === 'total'}{intl.number(row.downloads)}
						{:else}{intl.number(row[column.id])}{/if}
					{/snippet}
				</DataTable>
			</PageSection>
		{/if}
	</div>
{/if}

<style>
	.numbers {
		display: grid;
		gap: var(--space-4);
		min-inline-size: 0;
	}
	.pickers {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
	}
	.since {
		margin: 0;
		color: var(--on-surface-muted);
		font-size: 0.85rem;
	}
	.name {
		min-block-size: 2.75rem;
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-align: start;
		text-decoration: underline;
		cursor: pointer;
	}
</style>
