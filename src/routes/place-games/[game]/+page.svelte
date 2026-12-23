<script lang="ts">
	import { APP_NAME } from '#lib/core/brand.ts';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import { placeGame } from '#lib/features/modes/table-games.ts';
	import PlaceGamePage from '#lib/features/word-games/PlaceGamePage.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { PageProps } from './$types';

	/** A secret word game of places the app doesn't bring: one in the Library, or a room's. */
	let { params }: PageProps = $props();
</script>

<svelte:head>
	<title>{placeGame(params.game)?.name ?? t('modes.game.wordGames')} · {APP_NAME}</title>
</svelte:head>

<ErrorBoundary area="grimoire">
	{#key params.game}
		<PlaceGamePage game={params.game} />
	{/key}
</ErrorBoundary>
