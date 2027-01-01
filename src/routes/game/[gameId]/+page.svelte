<script module lang="ts">
	import { LazyView } from '#lib/ui/lazy-view.svelte.ts';

	// Most games are run by a Storyteller.
	const narrator = new LazyView(() => import('#lib/features/narrator/NarratorPage.svelte'));
</script>

<script lang="ts">
	import { APP_NAME } from '#lib/core/brand.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { gameSettings } from '#lib/features/game-settings/game-settings.svelte.ts';
	import GrimoirePage from '#lib/features/grimoire/GrimoirePage.svelte';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();
	// A game the app runs (Host: The app) has the narrator for its board, never the grimoire.
	const narrated = $derived(gameSettings.of(params.gameId).narrated);
</script>

<svelte:head>
	<title>{t('setup.grimoire')} · {APP_NAME}</title>
</svelte:head>

{#key params.gameId}
	{#if narrated}
		{#if narrator.current}<narrator.current gameId={params.gameId} />{/if}
	{:else}<GrimoirePage gameId={params.gameId} />{/if}
{/key}
