<script lang="ts">
	import {
		WEREWORDS_MAX_PLAYERS,
		WEREWORDS_MIN_PLAYERS,
		setupProblem,
		type WerewordsSetup
	} from '#lib/core/word-games/werewords.ts';
	import ClockField from '#lib/features/one-night/ClockField.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { werewords } from './werewords-game.svelte.ts';
	import { problemText } from './problem-text.ts';
	import WordGameSetup from './WordGameSetup.svelte';
	import WordsSection from './WordsSection.svelte';

	/**
	 * Werewords' own setup screen: the players and words every word game has, and how long
	 * the day lasts.
	 */
	const last = werewords.lastSetup();
	let players = $state<string[]>([...last.players]);
	let list = $state(last.list);
	let ownWords = $state<string[]>([...(last.ownWords ?? [])]);
	let seconds = $state(last.seconds);

	const setup = $derived<WerewordsSetup>({ players, list, ownWords, seconds });
	const problem = $derived(setupProblem(setup));

	function start() {
		werewords.start(setup);
	}
</script>

<WordGameSetup
	bind:players
	problem={problemText(problem, t('word-games.werewords'), {
		least: WEREWORDS_MIN_PLAYERS,
		most: WEREWORDS_MAX_PLAYERS
	})}
	onstart={start}
>
	<WordsSection bind:list bind:ownWords />
	<ClockField bind:seconds title={t('word-games.dayClock')} />
</WordGameSetup>
