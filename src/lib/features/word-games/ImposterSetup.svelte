<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import {
		CLUE_ROUND_CHOICES,
		OWN_WORDS,
		setupProblem,
		type ImposterSetup
	} from '#lib/core/word-games/imposter.ts';
	import { WORD_LISTS } from '#lib/core/word-games/word-lists.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import TextListField from '#lib/ui/primitives/TextListField.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { imposter } from './imposter-game.svelte.ts';

	/**
	 * Imposter's own part of New game, in place of the script and game mode when the Game is
	 * Imposter: the players' names, where the words come from (one of the app's lists or the
	 * host's own, Trevor 2026-12-17), whether each round shows a word grid, and how many clue
	 * rounds come before the vote.
	 */
	const last = imposter.lastSetup();
	let players = $state<string[]>([...last.players]);
	let list = $state(last.list);
	let ownWords = $state<string[]>([...(last.ownWords ?? [])]);
	let rounds = $state(last.rounds);
	let grid = $state(last.grid ?? false);

	const setup = $derived<ImposterSetup>({ players, rounds, list, ownWords, grid });
	const problem = $derived(setupProblem(setup));
	const listOptions = [
		...WORD_LISTS.map((l) => ({ value: l.id, label: l.name })),
		{ value: OWN_WORDS, label: t('word-games.ownWords') }
	];

	function start() {
		imposter.start(setup);
		void goto(resolve('/imposter'));
	}
</script>

<PageSection title={t('word-games.players')}>
	<TextListField
		label={t('word-games.players')}
		hideLabel
		values={players}
		onChange={(v) => (players = v)}
		rowLabel={(number) => t('word-games.player', { number })}
		removeLabel={(number) => t('word-games.removePlayer', { number })}
		addLabel={t('word-games.addPlayer')}
		maxlength={24}
		testid="imposter-players"
	/>
</PageSection>
<PageSection title={t('word-games.words')}>
	<Select
		label={t('word-games.words')}
		hideLabel
		value={list}
		options={listOptions}
		onChange={(v) => (list = v)}
		testid="imposter-list"
	/>
	<Toggle
		label={t('word-games.grid')}
		description={t('word-games.gridLine')}
		checked={grid}
		onChange={(v) => (grid = v)}
	/>
	{#if list === OWN_WORDS}
		<TextListField
			label={t('word-games.ownWords')}
			values={ownWords}
			onChange={(v) => (ownWords = v)}
			rowLabel={(number) => t('word-games.word', { number })}
			removeLabel={(number) => t('word-games.removeWord', { number })}
			addLabel={t('word-games.addWord')}
			maxlength={40}
			testid="imposter-own-words"
		/>
	{/if}
</PageSection>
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
<!-- Why Create game is off, on a line kept in place so nothing moves when it clears. -->
<p class="problem" data-testid="imposter-problem">
	{problem ? t(`word-games.problem.${problem}`) : ''}
</p>
<Button variant="accent" icon="grimoire" disabled={!!problem} onclick={start}
	>{t('modes.start')}</Button
>

<style>
	.problem {
		margin: 0;
		min-height: 1lh;
		color: var(--on-surface-muted);
		font-size: 0.9em;
	}
</style>
