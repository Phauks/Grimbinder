<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import type { TableGame } from '#lib/features/modes/game-choice.ts';
	import SetupProblem from '#lib/features/word-games/SetupProblem.svelte';
	import { cheeseThief } from './cheese-game.svelte.ts';
	import { oneNight } from './one-night-game.svelte.ts';

	/**
	 * New game's Create for One Night and Cheese Thief, with nothing else to choose (Trevor,
	 * 2026-12-18: "The point on the new game screen is to select what game to play, not the
	 * details yet"): the game's own screen opens on its setup, any game in play there left behind.
	 */
	interface Props {
		game: TableGame;
	}

	let { game }: Props = $props();

	function create() {
		if (game === 'one-night') {
			oneNight.set(undefined);
			void goto(resolve('/one-night'));
		} else {
			cheeseThief.set(undefined);
			void goto(resolve('/cheese-thief'));
		}
	}
</script>

<SetupProblem problem={undefined} onstart={create} />
