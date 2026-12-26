<script lang="ts">
	import type { QuickTableSetup } from '#lib/core/word-games/quick-party.ts';
	import type { QuickRules } from '#lib/core/data/ruleset/read-quick.ts';
	import { quickProblem, type QuickSetup } from '#lib/core/word-games/quick.ts';
	import ClockField from '#lib/features/one-night/ClockField.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { untrack } from 'svelte';
	import { problemText } from './problem-text.ts';
	import type { QuickStore } from './quick-games.svelte.ts';
	import type { RoomSetup } from './room-setup.ts';
	import WordGameSetup from './WordGameSetup.svelte';
	import WordsSection from './WordsSection.svelte';
	import { wordSources } from './word-sources.svelte.ts';

	/**
	 * The setup screen of a quick guessing game: the players, where the words come from, and how long each
	 * turn lasts. In a room (`room`), the players are who joined it, and the room starts it.
	 */
	interface Props {
		rules: QuickRules;
		store: QuickStore;
		room?: RoomSetup<QuickTableSetup>;
	}

	let { rules, store, room }: Props = $props();
	const last = untrack(() => store.lastSetup());
	let players = $state<string[]>([...last.players]);
	let list = $state(last.list);
	let ownWords = $state<string[]>([...(last.ownWords ?? [])]);
	let seconds = $state(last.seconds);

	const setup = $derived(
		wordSources.withList<QuickSetup>({
			players: room?.players ?? players,
			seconds,
			list,
			ownWords
		})
	);
	const problem = $derived(
		problemText(quickProblem(rules, setup), rules.name, {
			least: rules.setup.min,
			most: rules.setup.max
		})
	);

	function start() {
		if (room)
			room.onstart(wordSources.withList({ seconds, list, ownWords: $state.snapshot(ownWords) }));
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
	<ClockField bind:seconds title={t('word-games.eachTurn')} />
</WordGameSetup>
