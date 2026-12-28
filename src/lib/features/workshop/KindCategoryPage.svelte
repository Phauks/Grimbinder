<script lang="ts">
	import { resolve } from '$app/paths';
	import type { WorkshopAge, WorkshopChart } from '#lib/core/workshop/workshop-charts.ts';
	import type { WorkshopKind } from '#lib/core/workshop/workshop.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import { workshopList } from './workshop-list.svelte.ts';
	import { ageOptions, chartOptions } from './workshop-options.ts';
	import { categoryTitle } from './workshop-names.ts';
	import WorkshopTable from './WorkshopTable.svelte';

	/**
	 * One game's items of one kind, ranked by a chart, most downloaded first, and narrowed by how
	 * long they have been in the Workshop.
	 */
	interface Props {
		game: string;
		kind: WorkshopKind;
	}
	let { game, kind }: Props = $props();

	let chart = $state<WorkshopChart>('downloads');
	let age = $state<WorkshopAge>('any');
	const title = $derived(t(`workshop.kinds.${kind}`));
</script>

<svelte:head><title>{title}</title></svelte:head>

<Page
	crumbs={[
		{ label: t('workshop.categories.title'), href: resolve('/workshop/categories') },
		{
			label: categoryTitle(game, workshopList.games),
			href: resolve('/workshop/categories/[game]', { game })
		}
	]}
	{title}
>
	{#snippet toolbar()}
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
	{/snippet}
	<WorkshopTable filter={{ term: '', kind, game, tags: [] }} {chart} {age} />
</Page>
