<script lang="ts">
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import { OTHER_MAKERS_GAMES } from '#lib/core/workshop/other-makers-games.ts';
	import { kindTotals } from '#lib/core/workshop/workshop-categories.ts';
	import { ANY_GAME } from '#lib/core/workshop/workshop-search.ts';
	import { fitsAnyGame, type WorkshopKind } from '#lib/core/workshop/workshop.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Crumbs from '#lib/ui/layout/Crumbs.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import CategoryCards from './CategoryCards.svelte';
	import { workshopList } from './workshop-list.svelte.ts';
	import { categoryTitle } from './workshop-names.ts';
	import { kindIcon } from './workshop-text.ts';

	/** One game's kinds of Workshop items, or the kinds that fit any game (`ANY_GAME`). */
	interface Props {
		game: string;
	}
	let { game }: Props = $props();

	onMount(() => void workshopList.load());

	/** A game by another maker is no Workshop item itself; one from the Workshop is. */
	function shown(kind: WorkshopKind): boolean {
		if (game === ANY_GAME) return fitsAnyGame(kind);
		return kind !== 'game' || !OTHER_MAKERS_GAMES.has(game);
	}

	const name = $derived(categoryTitle(game, workshopList.games));
	const cards = $derived(
		[...kindTotals(workshopList.items, game)]
			.filter(([kind]) => shown(kind))
			.map(([kind, total]) => ({
				href: resolve('/workshop/categories/[game]/[kind]', { game, kind }),
				icon: kindIcon(kind),
				name: t(`workshop.kinds.${kind}`),
				total
			}))
	);
</script>

<svelte:head><title>{name}</title></svelte:head>

<Page title={name}>
	{#snippet subtitle()}
		<Crumbs
			crumbs={[{ label: t('workshop.categories.title'), href: resolve('/workshop/categories') }]}
		/>
	{/snippet}
	<CategoryCards label={name} {cards} />
</Page>
