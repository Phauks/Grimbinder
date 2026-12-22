<script lang="ts">
	import { resolve } from '$app/paths';
	import type { WorkshopChart } from '#lib/core/workshop/workshop-charts.ts';
	import type { WorkshopKind } from '#lib/core/workshop/workshop.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Crumbs from '#lib/ui/layout/Crumbs.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import { workshopList } from './workshop-list.svelte.ts';
	import { chartOptions } from './workshop-options.ts';
	import { categoryName } from './workshop-text.ts';
	import WorkshopTable from './WorkshopTable.svelte';

	/**
	 * One game's items of one kind, ranked by a chart, most downloaded first: a small category
	 * is often empty of anything new, so it doesn't open on Trending as Charts does.
	 */
	interface Props {
		game: string;
		kind: WorkshopKind;
	}
	let { game, kind }: Props = $props();

	let chart = $state<WorkshopChart>('downloads');
	const title = $derived(t(`workshop.kinds.${kind}`));
</script>

<svelte:head><title>{title}</title></svelte:head>

<Page {title}>
	{#snippet subtitle()}
		<Crumbs
			crumbs={[
				{ label: t('workshop.categories.title'), href: resolve('/workshop/categories') },
				{
					label: categoryName(game, workshopList.games),
					href: resolve('/workshop/categories/[game]', { game })
				}
			]}
		/>
	{/snippet}
	{#snippet toolbar()}
		<Select
			label={t('workshop.charts.chart')}
			hideLabel
			value={chart}
			options={chartOptions()}
			onChange={(value) => (chart = value)}
		/>
	{/snippet}
	<WorkshopTable filter={{ term: '', kind, game, tags: [] }} {chart} />
</Page>
