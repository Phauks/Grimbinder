<script lang="ts">
	import { APP_NAME } from '#lib/core/brand.ts';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import { roomsGame } from '#lib/features/modes/table-games.ts';
	import TwoRoomsPage from '#lib/features/two-rooms/TwoRoomsPage.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { PageProps } from './$types';

	/** A game of two rooms the app doesn't bring: one in the Library, or a room's. */
	let { params }: PageProps = $props();
</script>

<svelte:head>
	<title>{roomsGame(params.game)?.name ?? t('modes.game.partyGames')} · {APP_NAME}</title>
</svelte:head>

<ErrorBoundary area="grimoire">
	{#key params.game}
		<TwoRoomsPage game={params.game} />
	{/key}
</ErrorBoundary>
