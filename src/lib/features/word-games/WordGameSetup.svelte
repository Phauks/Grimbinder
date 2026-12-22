<script lang="ts">
	import type { Snippet } from 'svelte';
	import PlayedOn from '#lib/features/one-night/PlayedOn.svelte';
	import type { PlayedOnGame } from '#lib/features/one-night/played-on.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PlayersSection from './PlayersSection.svelte';
	import SetupProblem from './SetupProblem.svelte';

	/**
	 * A secret word game's own first screen, after New game picked the game (Trevor, 2026-12-18:
	 * "The point on the new game screen is to select what game to play, not the details yet"):
	 * how the table plays, the players, the game's own choices, then Start.
	 */
	interface Props {
		players: string[];
		/** Why Start is off, in words, or none. */
		problem: string | undefined;
		onstart: () => void;
		/** The game's own choices: its words, rounds or clock. */
		children?: Snippet;
		/** The game, once it can be played on each player's own device. */
		game?: PlayedOnGame;
		/** Who plays, in place of the names typed here: the room's lobby. */
		seats?: Snippet;
	}

	let { players = $bindable(), problem, onstart, children, game, seats }: Props = $props();
</script>

<div class="setup" data-testid="word-game-setup">
	<PlayedOn {game} />
	{#if seats}{@render seats()}{:else}<PlayersSection bind:players />{/if}
	{@render children?.()}
	<SetupProblem {problem} {onstart} label={t('word-games.start')} />
</div>

<style>
	.setup {
		display: grid;
		gap: var(--space-3);
	}
</style>
