<script lang="ts">
	import type { Snippet } from 'svelte';
	import { readSavedGame } from '#lib/core/engine/index.ts';
	import { parseEndReason } from '#lib/core/rules/game-end/saved-end-reason.ts';
	import type { GameOver, SharedGrimoire } from '#lib/core/sync/room.ts';
	import { parseStageStarts } from '#lib/features/board/game-progress.ts';
	import { provideCharacters } from '#lib/features/characters/character-context.ts';
	import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
	import { OpenGame } from '#lib/features/game/session.svelte.ts';
	import GameStory from './GameStory.svelte';
	import { gameStory, hasStory } from './story.ts';

	/**
	 * The story of the finished grimoire the Storyteller shared (Share grim), in a player's
	 * History. Without its history, or one this build can't read (the board itself says why),
	 * History stays as the town saw it (`town`).
	 */
	interface Props {
		grimoire: SharedGrimoire;
		ended?: Omit<GameOver, 'gameId'>;
		town?: Snippet;
	}
	let { grimoire, ended, town }: Props = $props();

	let told = $state.raw<OpenGame>();
	$effect(() => {
		const sent = grimoire;
		void loadOfficialData()
			.then((data) => {
				if (sent === grimoire) told = OpenGame.watch(data, readSavedGame(sent.saved));
			})
			.catch(() => (told = undefined));
	});
	provideCharacters(() => told?.characters);

	const stages = $derived(
		told && hasStory(told.session.log)
			? gameStory(told.game, told.session.log, told.characters, parseStageStarts(grimoire.starts))
			: undefined
	);
</script>

{#if told && stages}<GameStory
		game={told.game}
		characters={told.characters}
		{stages}
		ended={{ winner: ended?.winner, reason: parseEndReason(ended?.reason) }}
	/>{:else}{@render town?.()}{/if}
