<script lang="ts">
	import { loadCounts } from '#lib/features/errors/counts-api.ts';
	import {
		COUNT_PERIODS,
		type AppCounts,
		type CountPeriod,
		type ErrorCount,
		type VersionCounts
	} from '#lib/core/protocol/errors/counts-protocol.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import DataTable from '#lib/ui/table/DataTable.svelte';
	import type { DataColumn } from '#lib/ui/table/data-column.ts';
	import BarChart from '#lib/ui/charts/BarChart.svelte';
	import { periodBars, utcDay } from '#lib/core/stats/chart-bars.ts';

	/**
	 * Games started, phones joined and errors over time, and the last 90 days by version, to tell
	 * a bad release.
	 */

	let days = $state<CountPeriod>(30);
	let counts = $state.raw<AppCounts>({ days: [], versions: [], errors: [] });

	const names = {
		7: 'room.gameHistory.days7',
		30: 'room.gameHistory.days30',
		90: 'room.gameHistory.days90',
		365: 'server.counts.year',
		all: 'room.gameHistory.allTime'
	} as const;
	const periods = COUNT_PERIODS.map((n) => ({ value: String(n), label: t(names[n]) }));
	const number = (n: number) => intl.number(n);
	const day = (key: string) =>
		intl.date(new Date(`${key}T12:00:00Z`), { day: 'numeric', month: 'short' });

	const today = utcDay(Date.now());
	const charts = $derived(
		(['started', 'joined', 'errors', 'refused'] as const).map((key) => {
			const { span, bars } = periodBars(
				counts.days.map((d) => [d.day, d[key]] as const),
				days,
				today
			);
			const total = bars.reduce((sum, bar) => sum + bar.value, 0);
			return { key, label: t(`server.counts.${key}`), span, bars, total };
		})
	);

	// A phone shows the three numbers beside the version, with no room for a filter on each.
	const noFilter = 'Four columns share a phone, and the versions are few and newest first.';
	type VersionColumn = 'version' | 'since' | 'started' | 'joined' | 'errors';
	const versionColumns: DataColumn<VersionColumn, VersionCounts>[] = [
		{
			id: 'version',
			label: t('server.counts.version'),
			rowHeader: true,
			width: 'minmax(0, 26fr)',
			value: (v) => v.build.slice(0, 7)
		},
		{
			id: 'since',
			label: t('server.counts.since'),
			width: 'minmax(0, 20fr)',
			wide: true,
			noFilter
		},
		{
			id: 'started',
			align: 'end',
			label: t('server.counts.startedShort'),
			width: 'minmax(4rem, 18fr)',
			noFilter
		},
		{
			id: 'joined',
			align: 'end',
			label: t('server.counts.joinedShort'),
			width: 'minmax(4rem, 18fr)',
			noFilter
		},
		{
			id: 'errors',
			align: 'end',
			label: t('server.counts.errors'),
			width: 'minmax(4rem, 18fr)',
			noFilter
		}
	];

	type ErrorColumn = 'error' | 'place' | 'count' | 'version' | 'last';
	const errorColumns: DataColumn<ErrorColumn, ErrorCount>[] = [
		{
			id: 'error',
			label: t('server.counts.error'),
			rowHeader: true,
			width: 'minmax(0, 27fr)',
			value: (e) => `${e.name} ${e.area}`
		},
		{
			id: 'place',
			label: t('server.counts.place'),
			width: 'minmax(0, 42fr)',
			secondLine: true,
			value: (e) => e.place || t('common.none')
		},
		{
			id: 'count',
			align: 'end',
			label: t('server.counts.count'),
			width: 'minmax(5rem, 9fr)',
			secondLine: true,
			value: (e) => e.count
		},
		{
			id: 'version',
			label: t('server.counts.version'),
			width: 'minmax(0, 11fr)',
			wide: true,
			value: (e) => e.build.slice(0, 7)
		},
		{
			id: 'last',
			label: t('server.counts.last'),
			width: 'minmax(0, 11fr)',
			wide: true,
			value: (e) => e.last
		}
	];

	async function load() {
		try {
			counts = await loadCounts(days);
		} catch {
			toast(t('server.counts.loadFailed'), t('reports.sendFailedDetail'));
		}
	}
	$effect(() => void load());
</script>

<div class="period">
	<Select
		label={t('room.gameHistory.period')}
		value={String(days)}
		options={periods}
		onChange={(value) => (days = COUNT_PERIODS.find((n) => String(n) === value) ?? days)}
	/>
</div>
<div class="charts" data-testid="count-totals">
	{#each charts as { key, label, span, bars, total } (key)}
		<section>
			<h3>{label} <b>{number(total)}</b></h3>
			<BarChart {label} {bars} {span} say={number} />
		</section>
	{/each}
</div>
<PageSection title={t('server.counts.versions')}>
	<p>{t('server.counts.kept')}</p>
	<DataTable
		none={{ icon: 'data', text: t('none.copies') }}
		label={t('server.counts.versions')}
		columns={versionColumns}
		rows={counts.versions}
		key={(v) => v.build}
		controls={false}
		pageSize={10}
		testid="count-versions"
	>
		{#snippet cell(v, column)}
			{#if column.id === 'version'}<code>{v.build.slice(0, 7)}</code>
			{:else if column.id === 'since'}{day(v.since)}
			{:else if column.id === 'started'}{number(v.started)}
			{:else if column.id === 'joined'}{number(v.joined)}
			{:else}{number(v.errors)}{/if}
		{/snippet}
	</DataTable>
</PageSection>
<PageSection title={t('server.counts.errors')}>
	<DataTable
		none={{ icon: 'data', text: t('none.copies') }}
		label={t('server.counts.errors')}
		columns={errorColumns}
		rows={counts.errors}
		key={(e) => `${e.area} ${e.name} ${e.place} ${e.handled}`}
		hideKey="count-errors"
		pageSize={25}
		testid="count-errors"
	>
		{#snippet cell(e, column)}
			{#if column.id === 'error'}{e.name} <span class="area">{e.area}</span>
			{:else if column.id === 'place'}<code>{e.place || t('common.none')}</code>
			{:else if column.id === 'count'}{number(e.count)}
			{:else if column.id === 'version'}<code>{e.build.slice(0, 7)}</code>
			{:else}{day(e.last)}{/if}
		{/snippet}
	</DataTable>
</PageSection>

<style>
	.period {
		justify-self: start;
	}
	.charts {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
		gap: var(--space-3) var(--space-4);
	}
	h3 {
		margin: 0;
		font-size: 1rem;
		font-weight: inherit;
		color: var(--on-surface-muted);
	}
	b {
		font-family: var(--font-heading);
		font-size: 1.3rem;
		font-weight: inherit;
		color: var(--heading);
	}
	p {
		margin: 0 0 var(--space-2);
		color: var(--on-surface-muted);
	}
	.area {
		color: var(--on-surface-muted);
	}
	code {
		overflow-wrap: anywhere;
	}
</style>
