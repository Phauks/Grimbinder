<script lang="ts">
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import { OTHER_MAKERS_GAMES } from '#lib/core/workshop/other-makers-games.ts';
	import { gameTotals } from '#lib/core/workshop/workshop-categories.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import CategoryCards from './CategoryCards.svelte';
	import { workshopList } from './workshop-list.svelte.ts';
	import { categoryName } from './workshop-names.ts';

	/**
	 * Categories (Trevor, 2026-12-18, "Game, then kind"): each game by another maker that
	 * items are for, then the Workshop's own, then what fits any game. A card opens that game's kinds.
	 */
	onMount(() => void workshopList.load());

	const games = $derived([...OTHER_MAKERS_GAMES.keys(), ...workshopList.games.map((g) => g.id)]);
	const cards = $derived(
		[...gameTotals(workshopList.items, games)].map(([game, total]) => ({
			href: resolve('/workshop/categories/[game]', { game }),
			icon: 'grimoire' as const,
			name: categoryName(game, workshopList.games),
			total
		}))
	);
</script>

<Page title={t('workshop.categories.title')}>
	<CategoryCards label={t('workshop.categories.title')} {cards} />
</Page>
