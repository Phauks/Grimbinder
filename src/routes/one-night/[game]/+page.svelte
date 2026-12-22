<script lang="ts">
	import { APP_NAME } from '#lib/core/brand.ts';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import { nightGame } from '#lib/features/modes/table-games.ts';
	import NightPage from '#lib/features/one-night/NightPage.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { PageProps } from './$types';

	/** A one night game the app doesn't bring: one in the Library, or a room's. */
	let { params }: PageProps = $props();
</script>

<svelte:head>
	<title>{nightGame(params.game)?.name ?? t('modes.game.oneNightGames')} · {APP_NAME}</title>
</svelte:head>

<ErrorBoundary area="grimoire">
	{#key params.game}
		<NightPage game={params.game} />
	{/key}
</ErrorBoundary>
