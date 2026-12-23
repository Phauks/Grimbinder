<script lang="ts">
	import type { PlaceTableSetup } from '#lib/core/word-games/place-party.ts';
	import type { PlaceRules } from '#lib/core/word-games/place-rules.ts';
	import { placeProblem, type PlaceSetup } from '#lib/core/word-games/place.ts';
	import ClockField from '#lib/features/one-night/ClockField.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { untrack } from 'svelte';
	import type { PlaceStore } from './place-games.svelte.ts';
	import { problemText } from './problem-text.ts';
	import type { RoomSetup } from './room-setup.ts';
	import WordGameSetup from './WordGameSetup.svelte';

	/**
	 * The setup screen of a secret word game of places: the players, and how long each round's
	 * clock runs. The places are the file's. In a room (`room`), the players are who joined it, and
	 * the room deals.
	 */
	interface Props {
		rules: PlaceRules;
		store: PlaceStore;
		room?: RoomSetup<PlaceTableSetup>;
	}

	let { rules, store, room }: Props = $props();
	const last = untrack(() => store.lastSetup());
	let players = $state<string[]>([...last.players]);
	let seconds = $state(last.seconds);

	const setup = $derived<PlaceSetup>({ players: room?.players ?? players, seconds });
	const problem = $derived(
		problemText(placeProblem(rules, setup), rules.name, {
			least: rules.setup.min,
			most: rules.setup.max
		})
	);

	function start() {
		if (room) room.onstart({ seconds });
		else store.start($state.snapshot(setup));
	}
</script>

<WordGameSetup
	bind:players
	game={rules.id}
	seats={room?.seats}
	problem={room?.problem ?? problem}
	onstart={start}
>
	<ClockField bind:seconds title={t('word-games.roundClock')} />
</WordGameSetup>
