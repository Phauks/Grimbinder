<script lang="ts">
	import { onDestroy } from 'svelte';
	import type { GameId } from '#lib/core/model/index.ts';
	import WithSavedGame from '#lib/features/game/WithSavedGame.svelte';
	import type { OpenGame } from '#lib/features/game/session.svelte.ts';
	import { attachRoom, leaveRoomGame } from '#lib/features/room/host.svelte.ts';
	import { followHostCall } from '#lib/features/room/host-call.svelte.ts';
	import GameCallSound from '#lib/features/voice/GameCallSound.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import Spinner from '#lib/ui/primitives/Spinner.svelte';
	import NarratorScreen from './NarratorScreen.svelte';

	/**
	 * A game the app runs (Host: The app), opened from this device: its narrator. This device
	 * runs the room too, as a Storyteller's does: phones follow the game, and its pane has the
	 * room's players, chat and call.
	 */
	interface Props {
		gameId: GameId;
	}

	let { gameId }: Props = $props();

	let opened = $state.raw<OpenGame>();
	followHostCall(() => opened, { switches: true });

	onDestroy(() => leaveRoomGame(opened));
	function prepare(open: OpenGame) {
		attachRoom(open);
		opened = open;
		return open;
	}
</script>

<GameCallSound />
<WithSavedGame {gameId} area="narrator" {prepare}>
	{#snippet children(open)}<NarratorScreen {open} />{/snippet}
	{#snippet fallback({ kind, message })}
		<Page title={t('narrator.title')}>
			<p aria-busy={kind === 'loading'} role={kind === 'error' ? 'alert' : undefined}>
				{#if kind === 'loading'}<Spinner />{/if}
				{message}
			</p>
		</Page>
	{/snippet}
</WithSavedGame>
