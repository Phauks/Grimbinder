<script lang="ts">
	import PlayerHistory from '#lib/features/player/PlayerHistory.svelte';
	import SharedStory from '#lib/features/grimoire/SharedStory.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import type { PlayedGame } from '#lib/core/protocol/history/played-game.ts';
	import { playedStory } from './played-games.ts';

	/**
	 * A game this person played in, told as their History told it at the table: the whole story
	 * when the Storyteller shared the grimoire, else the game as the town saw it. It is kept on
	 * the device that was at the table, so another of the account's devices says so.
	 */
	interface Props {
		open: boolean;
		played: PlayedGame;
	}
	let { open = $bindable(), played }: Props = $props();
</script>

<Dialog bind:open title={played.script ?? t('history.title')} size="full">
	{#if open}{#await playedStory(played.gameId) then story}
			{#snippet town()}{#if story?.history}<PlayerHistory
						seats={story.seats}
						history={story.history}
					/>{:else}<NoneState
						icon="history"
						text={t('history.storyElsewhere')}
						fill
					/>{/if}{/snippet}
			{#if story?.grimoire}<SharedStory
					grimoire={story.grimoire}
					ended={{ winner: played.winner, reason: played.reason }}
					{town}
				/>{:else}{@render town()}{/if}
		{/await}{/if}
</Dialog>
