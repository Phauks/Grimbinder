<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { APP_NAME } from '#lib/core/brand.ts';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import { roomHost } from '#lib/features/room/host.svelte.ts';
	import RoomVote from '#lib/features/room/RoomVote.svelte';
	import { voteTitleKey } from '#lib/features/room/vote-title.ts';
	import { pickFromVote, type VotePick } from '#lib/features/room/vote-pick.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';

	/** Play goes back to New game with the winner chosen. */
	function play(pick: VotePick) {
		pickFromVote(pick);
		void goto(resolve('/new'));
	}
</script>

<svelte:head>
	<title>{`${t('room.scriptVote.page')} · ${APP_NAME}`}</title>
</svelte:head>

<!-- One title, what is voted on as its byline (Trevor, 2026-12-18). -->
<Page title={t('room.scriptVote.page')}>
	{#snippet subtitle()}{t(voteTitleKey(roomHost().scriptVote))}{/snippet}
	<ErrorBoundary area="grimoire">
		<RoomVote onPlay={play} onBack={() => void goto(resolve('/new'))} />
	</ErrorBoundary>
</Page>
