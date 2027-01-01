<script lang="ts">
	import type { TrickRules } from '#lib/core/data/ruleset/read-trick.ts';
	import { trickProblem } from '#lib/core/trick-games/game.ts';
	import type { TrickSetup } from '#lib/core/trick-games/party.ts';
	import { problemText } from '#lib/features/word-games/problem-text.ts';
	import type { RoomSetup } from '#lib/features/word-games/room-setup.ts';
	import WordGameSetup from '#lib/features/word-games/WordGameSetup.svelte';
	import { untrack } from 'svelte';
	import type { TrickStore } from './trick-games.svelte.ts';

	/**
	 * The setup screen of a trick-taking game: only who plays, as its file says the rest. In a
	 * room (`room`), the players are who joined it, and the room starts it.
	 */
	interface Props {
		rules: TrickRules;
		store: TrickStore;
		room?: RoomSetup<TrickSetup>;
	}

	let { rules, store, room }: Props = $props();
	let players = $state<string[]>([...untrack(() => store.lastSetup()).players]);
	const problem = $derived(
		problemText(trickProblem(rules, room?.players ?? players), rules.name, {
			least: rules.setup.min,
			most: rules.setup.max
		})
	);
</script>

<WordGameSetup
	bind:players
	game={rules.id}
	atTable={!!room}
	problem={room?.problem ?? problem}
	onstart={() => (room ? room.onstart({}) : store.start({ players: $state.snapshot(players) }))}
/>
