<script lang="ts">
	import { APP_NAME } from '#lib/core/brand.ts';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import { bluffGame } from '#lib/features/modes/table-games.ts';
	import BluffGamePage from '#lib/features/word-games/BluffGamePage.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { PageProps } from './$types';

	/** A game of made-up answers the app doesn't bring: one in the Library, or a room's. */
	let { params }: PageProps = $props();
</script>

<svelte:head>
	<title>{bluffGame(params.game)?.name ?? t('modes.game.wordGames')} · {APP_NAME}</title>
</svelte:head>

<ErrorBoundary area="grimoire">
	{#key params.game}
		<BluffGamePage game={params.game} />
	{/key}
</ErrorBoundary>
