<script lang="ts">
	import type { AskRules } from '#lib/core/word-games/ask-rules.ts';
	import type { AskTableSetup } from '#lib/core/word-games/ask-party.ts';
	import { askProblem, type AskSetup } from '#lib/core/word-games/ask.ts';
	import ClockField from '#lib/features/one-night/ClockField.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { untrack } from 'svelte';
	import type { AskStore } from './ask-games.svelte.ts';
	import { problemText } from './problem-text.ts';
	import type { RoomSetup } from './room-setup.ts';
	import WordGameSetup from './WordGameSetup.svelte';
	import WordsSection from './WordsSection.svelte';
	import { wordSources } from './word-sources.svelte.ts';

	/**
	 * The setup screen of a secret word game of questions: the players and words every word game
	 * has, and how long the table has to find the word. In a room (`room`), the players are who
	 * joined it, and the room deals.
	 */
	interface Props {
		rules: AskRules;
		store: AskStore;
		room?: RoomSetup<AskTableSetup>;
	}

	let { rules, store, room }: Props = $props();
	const last = untrack(() => store.lastSetup());
	let players = $state<string[]>([...last.players]);
	let list = $state(last.list);
	let ownWords = $state<string[]>([...(last.ownWords ?? [])]);
	let seconds = $state(last.seconds);

	const setup = $derived(
		wordSources.withList<AskSetup>({
			players: room?.players ?? players,
			list,
			ownWords,
			seconds
		})
	);
	const problem = $derived(
		problemText(askProblem(rules, setup), rules.name, {
			least: rules.setup.min,
			most: rules.setup.max
		})
	);

	function start() {
		if (room)
			room.onstart(wordSources.withList({ list, ownWords: $state.snapshot(ownWords), seconds }));
		else store.start($state.snapshot(setup));
	}
</script>

<WordGameSetup
	bind:players
	game={rules.id}
	atTable={!!room}
	problem={room?.problem ?? problem}
	onstart={start}
>
	<WordsSection bind:list bind:ownWords find={!room} />
	<ClockField bind:seconds title={t('word-games.questionClock')} />
</WordGameSetup>
