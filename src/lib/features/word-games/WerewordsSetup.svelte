<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import {
		WEREWORDS_MAX_PLAYERS,
		WEREWORDS_MIN_PLAYERS,
		WEREWORDS_MINUTE_CHOICES,
		setupProblem,
		type WerewordsSetup
	} from '#lib/core/word-games/werewords.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import { werewords } from './werewords-game.svelte.ts';
	import PlayersSection from './PlayersSection.svelte';
	import { problemText } from './problem-text.ts';
	import SetupProblem from './SetupProblem.svelte';
	import WordsSection from './WordsSection.svelte';

	/**
	 * Werewords' own part of New game: the players and words every word game has, and how long
	 * the day lasts.
	 */
	const last = werewords.lastSetup();
	let players = $state<string[]>([...last.players]);
	let list = $state(last.list);
	let ownWords = $state<string[]>([...(last.ownWords ?? [])]);
	let minutes = $state(last.minutes);

	const setup = $derived<WerewordsSetup>({ players, list, ownWords, minutes });
	const problem = $derived(setupProblem(setup));

	function start() {
		werewords.start(setup);
		void goto(resolve('/werewords'));
	}
</script>

<PlayersSection bind:players />
<WordsSection bind:list bind:ownWords />
<PageSection title={t('word-games.dayClock')}>
	<NumberSelect
		label={t('word-games.dayClock')}
		hideLabel
		value={minutes}
		max={WEREWORDS_MINUTE_CHOICES.at(-1) ?? 8}
		values={WEREWORDS_MINUTE_CHOICES}
		format={(m) => t('word-games.minutes', { count: m })}
		onchange={(v) => (minutes = v)}
	/>
</PageSection>
<SetupProblem
	problem={problemText(problem, t('word-games.werewords'), {
		least: WEREWORDS_MIN_PLAYERS,
		most: WEREWORDS_MAX_PLAYERS
	})}
	onstart={start}
/>
