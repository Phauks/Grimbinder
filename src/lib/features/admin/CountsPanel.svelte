<script lang="ts">
	import { loadCounts } from '#lib/features/errors/counts-api.ts';
	import {
		COUNT_PERIODS,
		type AppCounts,
		type CountPeriod,
		type ErrorCount,
		type VersionCounts
	} from '#lib/features/errors/counts-protocol.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import StatCards from '#lib/ui/layout/StatCards.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import DataTable, { type DataColumn } from '#lib/ui/table/DataTable.svelte';

	/** Errors by version, beside the games started and joined with it, to tell a bad release. */

	let days = $state<CountPeriod>(30);
	let counts = $state.raw<AppCounts>({ versions: [], errors: [] });

	const periods = COUNT_PERIODS.map((n) => ({
		value: String(n),
		label: t(`room.gameHistory.days${n}`)
	}));
	const number = (n: number) => intl.number(n);
	const day = (key: string) =>
		intl.date(new Date(`${key}T12:00:00Z`), { day: 'numeric', month: 'short' });
	const perGame = (errors: number, games: number) =>
		games ? intl.number((errors / games) * 100, { maximumFractionDigits: 1 }) : t('common.none');

	const total = (key: 'started' | 'joined' | 'errors') =>
		counts.versions.reduce((sum, version) => sum + version[key], 0);
	const cards = $derived([
		{ label: t('server.counts.started'), value: number(total('started')) },
		{ label: t('server.counts.joined'), value: number(total('joined')) },
		{ label: t('server.counts.errors'), value: number(total('errors')) },
		{
			label: t('server.counts.perGame'),
			value: perGame(total('errors'), total('started') + total('joined'))
		}
	]);

	type VersionColumn = 'version' | 'since' | 'started' | 'joined' | 'errors' | 'perGame';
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
			width: 'minmax(0, 16fr)',
			wide: true,
			value: (v) => v.since
		},
		{
			id: 'started',
			align: 'end',
			label: t('server.counts.started'),
			width: 'minmax(0, 16fr)',
			wide: true,
			value: (v) => v.started
		},
		{
			id: 'joined',
			align: 'end',
			label: t('server.counts.joined'),
			width: 'minmax(0, 16fr)',
			wide: true,
			value: (v) => v.joined
		},
		{
			id: 'errors',
			align: 'end',
			label: t('server.counts.errors'),
			width: 'minmax(5rem, 12fr)',
			value: (v) => v.errors
		},
		{
			id: 'perGame',
			align: 'end',
			label: t('server.counts.perGame'),
			width: 'minmax(9rem, 20fr)',
			value: (v) => v.errors / Math.max(1, v.started + v.joined)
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
<StatCards stats={cards} testid="count-totals" />
<PageSection title={t('server.counts.versions')}>
	<DataTable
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
			{:else if column.id === 'errors'}{number(v.errors)}
			{:else}{perGame(v.errors, v.started + v.joined)}{/if}
		{/snippet}
	</DataTable>
</PageSection>
<PageSection title={t('server.counts.errors')}>
	<DataTable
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
	.area {
		color: var(--on-surface-muted);
	}
	code {
		overflow-wrap: anywhere;
	}
</style>
