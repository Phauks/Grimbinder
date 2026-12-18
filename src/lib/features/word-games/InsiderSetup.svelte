<script lang="ts">
	import { setupProblem, type InsiderSetup } from '#lib/core/word-games/insider.ts';
	import ClockField from '#lib/features/one-night/ClockField.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { insider } from './insider-game.svelte.ts';
	import { problemText } from './problem-text.ts';
	import WordGameSetup from './WordGameSetup.svelte';
	import WordsSection from './WordsSection.svelte';

	/**
	 * Insider's own setup screen: the players and words every word game has, and how long
	 * the table has to find the word.
	 */
	const last = insider.lastSetup();
	let players = $state<string[]>([...last.players]);
	let list = $state(last.list);
	let ownWords = $state<string[]>([...(last.ownWords ?? [])]);
	let seconds = $state(last.seconds);

	const setup = $derived<InsiderSetup>({ players, list, ownWords, seconds });
	const problem = $derived(setupProblem(setup));

	function start() {
		insider.start(setup);
	}
</script>

<WordGameSetup
	bind:players
	problem={problemText(problem, t('word-games.insider'), { least: 4 })}
	onstart={start}
>
	<WordsSection bind:list bind:ownWords />
	<ClockField bind:seconds title={t('word-games.questionClock')} />
</WordGameSetup>
