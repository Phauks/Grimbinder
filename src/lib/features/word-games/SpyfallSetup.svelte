<script lang="ts">
	import { setupProblem, type SpyfallSetup } from '#lib/core/word-games/spyfall.ts';
	import type { SpyfallTableSetup } from '#lib/core/word-games/spyfall-party.ts';
	import ClockField from '#lib/features/one-night/ClockField.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { problemText } from './problem-text.ts';
	import type { RoomSetup } from './room-setup.ts';
	import WordGameSetup from './WordGameSetup.svelte';
	import { spyfall } from './spyfall-game.svelte.ts';

	/**
	 * Spyfall's own setup screen: the players, and how long each round's clock runs. The
	 * places and roles are the app's own.
	 * In a room (`room`), the players are who joined it, and the room deals.
	 */
	interface Props {
		room?: RoomSetup<SpyfallTableSetup>;
	}

	let { room }: Props = $props();
	const last = spyfall.lastSetup();
	let players = $state<string[]>([...last.players]);
	let seconds = $state(last.seconds);

	const setup = $derived<SpyfallSetup>({ players: room?.players ?? players, seconds });
	const problem = $derived(setupProblem(setup));

	function start() {
		if (room) room.onstart({ seconds });
		else spyfall.start(setup);
	}
</script>

<WordGameSetup
	bind:players
	game="spyfall"
	seats={room?.seats}
	problem={room?.problem ?? problemText(problem, t('word-games.spyfall'), { most: 12 })}
	onstart={start}
>
	<ClockField bind:seconds title={t('word-games.roundClock')} />
</WordGameSetup>
