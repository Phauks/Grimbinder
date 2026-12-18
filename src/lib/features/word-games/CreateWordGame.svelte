<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import type { WordGame } from '#lib/features/modes/game-choice.ts';
	import { fakeArtist } from './fake-artist-game.svelte.ts';
	import { imposter } from './imposter-game.svelte.ts';
	import { insider } from './insider-game.svelte.ts';
	import SetupProblem from './SetupProblem.svelte';
	import { spyfall } from './spyfall-game.svelte.ts';
	import { undercover } from './undercover-game.svelte.ts';
	import { werewords } from './werewords-game.svelte.ts';

	/**
	 * New game's Create for a secret word game, with nothing else to choose (Trevor, 2026-12-18:
	 * "The point on the new game screen is to select what game to play, not the details yet"):
	 * the game's own screen opens on its setup, any game in play there left behind.
	 */
	interface Props {
		game: WordGame;
	}

	let { game }: Props = $props();

	const GAMES = {
		imposter: { store: imposter, page: () => resolve('/imposter') },
		undercover: { store: undercover, page: () => resolve('/undercover') },
		spyfall: { store: spyfall, page: () => resolve('/spyfall') },
		insider: { store: insider, page: () => resolve('/insider') },
		werewords: { store: werewords, page: () => resolve('/werewords') },
		'fake-artist': { store: fakeArtist, page: () => resolve('/fake-artist') }
	} as const satisfies Record<WordGame, { store: { set(game: undefined): void }; page(): string }>;

	function create() {
		GAMES[game].store.set(undefined);
		void goto(GAMES[game].page());
	}
</script>

<SetupProblem problem={undefined} onstart={create} />
