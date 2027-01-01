<script lang="ts">
	import { APP_NAME } from '#lib/core/brand.ts';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import { trickGame } from '#lib/features/modes/table-games.ts';
	import TrickGamePage from '#lib/features/trick-games/TrickGamePage.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { PageProps } from './$types';

	/** A trick-taking card game the app doesn't bring: one in the Library, or a room's. */
	let { params }: PageProps = $props();
</script>

<svelte:head>
	<title>{trickGame(params.game)?.name ?? t('trick-games.kind')} · {APP_NAME}</title>
</svelte:head>

<ErrorBoundary area="grimoire">
	{#key params.game}
		<TrickGamePage game={params.game} />
	{/key}
</ErrorBoundary>
