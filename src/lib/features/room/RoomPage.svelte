<script lang="ts">
	import Spinner from '#lib/ui/primitives/Spinner.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { untrack } from 'svelte';
	import type { GameId } from '#lib/core/model/index.ts';
	import type { OpenGame } from '#lib/features/game/session.svelte.ts';
	import WithSavedGame from '#lib/features/game/WithSavedGame.svelte';
	import { resolve } from '$app/paths';
	import Page from '#lib/ui/layout/Page.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import SoundboardLink from '#lib/features/sound/SoundboardLink.svelte';
	import { prepareRoom } from './host.svelte.ts';
	import PlayerFeedbackSection from './PlayerFeedbackSection.svelte';
	import PlayersPanel from './PlayersPanel.svelte';
	import RoomPanel from './RoomPanel.svelte';
	import { endedGames } from '#lib/features/board/device-notes.ts';

	interface Props {
		gameId: GameId;
		/** Players (Trevor, 2026-10-29) rather than Share: the same page, its own panel. */
		players?: boolean;
	}

	let { gameId, players = false }: Props = $props();

	// The room opens while the game loads, not after; Players needs no room (its notes).
	// The page is keyed by game and never switches between Share and Players.
	if (!untrack(() => players)) prepareRoom();
</script>

<!--
	The shared page header (Trevor, 2026-12-18: one header on every page): the hamburger before
	the title, and the board as an icon on the title row in place of a Back button.
-->
<Page title={players ? t('room.players.title') : t('room.title')} gameMenu fill={players}>
	{#snippet actions()}<IconButton
			icon="grimoire"
			label={t('room.board')}
			href={resolve('/game/[gameId]', { gameId })}
			inApp
			data-way-back
		/>{/snippet}
	<WithSavedGame {gameId} area="grimoire">
		{#snippet children(game: OpenGame)}
			{#if players}<PlayersPanel {game} />{#if endedGames.read()[gameId]}<PlayerFeedbackSection
						{game}
						ended
					/>{/if}{:else}<RoomPanel {game} />{/if}
		{/snippet}
		{#snippet fallback({ kind, message })}
			<p
				class="message"
				aria-busy={kind === 'loading'}
				role={kind === 'error' ? 'alert' : undefined}
			>
				{#if kind === 'loading'}<Spinner />{/if}
				{message}
			</p>
		{/snippet}
	</WithSavedGame>
</Page>

<SoundboardLink />

<style>
	.message {
		min-height: 60dvh;
		margin: 0;
		color: var(--on-surface-muted);
	}
</style>
