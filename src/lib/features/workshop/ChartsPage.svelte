<script lang="ts">
	import { WORKSHOP_CHARTS, type WorkshopChart } from '#lib/core/workshop/workshop-charts.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import type { SearchKind } from './search-kind.ts';
	import { gameOptions, kindOptions } from './workshop-options.ts';
	import WorkshopTable from './WorkshopTable.svelte';

	/**
	 * Charts (Trevor, 2026-12-18, menu option A): the Workshop's items ranked one way, narrowed
	 * by kind and game, in Search's own table.
	 */
	let chart = $state<WorkshopChart>('trending-week');
	let kind = $state<SearchKind>('all');
	let game = $state('all');

	const chartOptions = $derived(
		WORKSHOP_CHARTS.map((c) => ({ value: c, label: t(`workshop.chart.${c}`) }))
	);
	const filter = $derived({
		term: '',
		kind: kind === 'all' ? undefined : kind,
		game: game === 'all' ? undefined : game,
		tags: []
	});
</script>

<Page title={t('workshop.charts.title')}>
	{#snippet toolbar()}
		<div class="filters">
			<Select
				label={t('workshop.charts.chart')}
				hideLabel
				value={chart}
				options={chartOptions}
				onChange={(value) => (chart = value)}
			/>
			<Select
				label={t('workshop.filter.kind')}
				hideLabel
				value={kind}
				options={kindOptions()}
				onChange={(value) => (kind = value)}
			/>
			<Select
				label={t('workshop.filter.game')}
				hideLabel
				value={game}
				options={gameOptions()}
				onChange={(value) => (game = value)}
			/>
		</div>
	{/snippet}
	<WorkshopTable {filter} {chart} />
</Page>

<style>
	/* Three drop-downs in a row; on a phone the chart takes its own row. */
	.filters {
		flex: 1 1 100%;
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 16rem));
		gap: var(--space-2);
	}
	@media (max-width: 44rem) {
		.filters {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.filters > :global(:first-child) {
			grid-column: 1 / -1;
		}
	}
</style>
