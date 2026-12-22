<script lang="ts">
	import { APP_NAME } from '#lib/core/brand.ts';
	import ElectionPage from '#lib/features/elections/ElectionPage.svelte';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import { electionGame } from '#lib/features/modes/table-games.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { PageProps } from './$types';

	/** A game of elections the app doesn't bring: one in the Library, or a room's. */
	let { params }: PageProps = $props();
</script>

<svelte:head>
	<title>{electionGame(params.game)?.name ?? t('modes.game.electionGames')} · {APP_NAME}</title>
</svelte:head>

<ErrorBoundary area="grimoire">
	{#key params.game}
		<ElectionPage game={params.game} />
	{/key}
</ErrorBoundary>
