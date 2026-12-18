<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import {
		setupProblem,
		UNDERCOVER_CHOICES,
		type UndercoverSetup
	} from '#lib/core/word-games/undercover.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { problemText } from './problem-text.ts';
	import SetupProblem from './SetupProblem.svelte';
	import PlayersSection from './PlayersSection.svelte';
	import WordsSection from './WordsSection.svelte';
	import { undercover } from './undercover-game.svelte.ts';

	/**
	 * Undercover's own part of New game: the players and words every word game has (the near
	 * word is drawn from the same list), how many Undercovers, and whether Mr. White plays.
	 */
	const last = undercover.lastSetup();
	let players = $state<string[]>([...last.players]);
	let list = $state(last.list);
	let ownWords = $state<string[]>([...(last.ownWords ?? [])]);
	let undercovers = $state(last.undercovers);
	let mrWhite = $state(last.mrWhite);

	const setup = $derived<UndercoverSetup>({ players, list, ownWords, undercovers, mrWhite });
	const problem = $derived(setupProblem(setup));

	function start() {
		undercover.start(setup);
		void goto(resolve('/undercover'));
	}
</script>

<PlayersSection bind:players />
<WordsSection bind:list bind:ownWords />
<PageSection title={t('word-games.roles')}>
	<NumberSelect
		label={t('word-games.undercovers')}
		value={undercovers}
		max={UNDERCOVER_CHOICES.at(-1) ?? 3}
		values={UNDERCOVER_CHOICES}
		onchange={(v) => (undercovers = v)}
	/>
	<Toggle
		label={t('word-games.mrWhite')}
		description={t('word-games.mrWhiteLine')}
		checked={mrWhite}
		onChange={(v) => (mrWhite = v)}
	/>
</PageSection>
<SetupProblem problem={problemText(problem, t('word-games.undercover'))} onstart={start} />
