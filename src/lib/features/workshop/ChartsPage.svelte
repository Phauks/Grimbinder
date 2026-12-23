<script lang="ts">
	import type { WorkshopAge, WorkshopChart } from '#lib/core/workshop/workshop-charts.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import type { SearchKind } from './search-kind.ts';
	import { ageOptions, chartOptions, gameOptions, kindOptions } from './workshop-options.ts';
	import WorkshopTable from './WorkshopTable.svelte';

	/**
	 * Charts (Trevor, 2026-12-18, menu option A): the Workshop's items ranked one way, narrowed
	 * by how long they have been in it, kind and game, in Search's own table.
	 */
	let chart = $state<WorkshopChart>('trending');
	let age = $state<WorkshopAge>('any');
	let kind = $state<SearchKind>('all');
	let game = $state('all');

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
				options={chartOptions()}
				onChange={(value) => (chart = value)}
			/>
			<Select
				label={t('workshop.charts.age')}
				hideLabel
				value={age}
				options={ageOptions()}
				onChange={(value) => (age = value)}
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
	<WorkshopTable {filter} {chart} {age} />
</Page>

<style>
	/* Four drop-downs in a row; on a phone two rows of two. */
	.filters {
		flex: 1 1 100%;
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 16rem));
		gap: var(--space-2);
	}
	@media (max-width: 44rem) {
		.filters {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
</style>
