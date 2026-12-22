<script lang="ts">
	import {
		HEADS_UP_MIN_PLAYERS,
		setupProblem,
		type HeadsUpSetup
	} from '#lib/core/word-games/heads-up.ts';
	import type { HeadsUpTableSetup } from '#lib/core/word-games/heads-up-party.ts';
	import ClockField from '#lib/features/one-night/ClockField.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { headsUp } from './heads-up-game.svelte.ts';
	import { problemText } from './problem-text.ts';
	import type { RoomSetup } from './room-setup.ts';
	import WordGameSetup from './WordGameSetup.svelte';
	import WordsSection from './WordsSection.svelte';

	/**
	 * Heads Up!'s own setup screen: the players, where the words come from, and how long each
	 * turn lasts. In a room (`room`), the players are who joined it, and the room starts it.
	 */
	interface Props {
		room?: RoomSetup<HeadsUpTableSetup>;
	}

	let { room }: Props = $props();
	const last = headsUp.lastSetup();
	let players = $state<string[]>([...last.players]);
	let list = $state(last.list);
	let ownWords = $state<string[]>([...(last.ownWords ?? [])]);
	let seconds = $state(last.seconds);

	const setup = $derived<HeadsUpSetup>({
		players: room?.players ?? players,
		seconds,
		list,
		ownWords
	});
	const problem = $derived(setupProblem(setup));

	function start() {
		if (room) room.onstart({ seconds, list, ownWords: $state.snapshot(ownWords) });
		else headsUp.start(setup);
	}
</script>

<WordGameSetup
	bind:players
	game="heads-up"
	seats={room?.seats}
	problem={room?.problem ??
		problemText(problem, t('word-games.heads-up'), { least: HEADS_UP_MIN_PLAYERS })}
	onstart={start}
>
	<WordsSection bind:list bind:ownWords />
	<ClockField bind:seconds title={t('word-games.eachTurn')} />
</WordGameSetup>
