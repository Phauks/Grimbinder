<script lang="ts">
	import {
		CLUE_ROUND_CHOICES,
		setupProblem,
		type ImposterSetup
	} from '#lib/core/word-games/imposter.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { imposter } from './imposter-game.svelte.ts';
	import { problemText } from './problem-text.ts';
	import WordGameSetup from './WordGameSetup.svelte';
	import WordsSection from './WordsSection.svelte';

	/**
	 * Imposter's own setup screen, in place of the script and game mode when the Game is
	 * Imposter: the players and words every word game has, whether each round shows a word
	 * grid, and how many clue rounds come before the vote.
	 */
	const last = imposter.lastSetup();
	let players = $state<string[]>([...last.players]);
	let list = $state(last.list);
	let ownWords = $state<string[]>([...(last.ownWords ?? [])]);
	let rounds = $state(last.rounds);
	let grid = $state(last.grid ?? false);

	const setup = $derived<ImposterSetup>({ players, rounds, list, ownWords, grid });
	const problem = $derived(setupProblem(setup));

	function start() {
		imposter.start(setup);
	}
</script>

<WordGameSetup
	bind:players
	problem={problemText(problem, t('word-games.imposter'))}
	onstart={start}
>
	<WordsSection bind:list bind:ownWords>
		<Toggle
			label={t('word-games.grid')}
			description={t('word-games.gridLine')}
			checked={grid}
			onChange={(v) => (grid = v)}
		/>
	</WordsSection>
	<PageSection title={t('word-games.clueRounds')}>
		<NumberSelect
			label={t('word-games.clueRounds')}
			hideLabel
			value={rounds}
			max={CLUE_ROUND_CHOICES.at(-1) ?? 3}
			values={CLUE_ROUND_CHOICES}
			onchange={(v) => (rounds = v)}
		/>
	</PageSection>
</WordGameSetup>
