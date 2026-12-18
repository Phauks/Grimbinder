<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import {
		INSIDER_MINUTE_CHOICES,
		setupProblem,
		type InsiderSetup
	} from '#lib/core/word-games/insider.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import { insider } from './insider-game.svelte.ts';
	import PlayersSection from './PlayersSection.svelte';
	import { problemText } from './problem-text.ts';
	import SetupProblem from './SetupProblem.svelte';
	import WordsSection from './WordsSection.svelte';

	/**
	 * Insider's own part of New game: the players and words every word game has, and how long
	 * the table has to find the word.
	 */
	const last = insider.lastSetup();
	let players = $state<string[]>([...last.players]);
	let list = $state(last.list);
	let ownWords = $state<string[]>([...(last.ownWords ?? [])]);
	let minutes = $state(last.minutes);

	const setup = $derived<InsiderSetup>({ players, list, ownWords, minutes });
	const problem = $derived(setupProblem(setup));

	function start() {
		insider.start(setup);
		void goto(resolve('/insider'));
	}
</script>

<PlayersSection bind:players />
<WordsSection bind:list bind:ownWords />
<PageSection title={t('word-games.questionClock')}>
	<NumberSelect
		label={t('word-games.questionClock')}
		hideLabel
		value={minutes}
		max={INSIDER_MINUTE_CHOICES.at(-1) ?? 7}
		values={INSIDER_MINUTE_CHOICES}
		format={(m) => t('word-games.minutes', { count: m })}
		onchange={(v) => (minutes = v)}
	/>
</PageSection>
<SetupProblem
	problem={problemText(problem, t('word-games.insider'), { least: 4 })}
	onstart={start}
/>
