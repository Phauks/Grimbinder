<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import SearchField from '#lib/ui/primitives/SearchField.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import {
		ALL_GAMES,
		categoryOfGame,
		categoryOptions,
		gameOptions,
		needsNoStoryteller
	} from './game-choice.ts';

	/**
	 * New game's choice of a game: a search, then the category, which loads the list of its games
	 * (Trevor, 2026-12-18). The parts are lines of the caller's own grid.
	 */
	interface Props {
		/** The chosen game, as `gameOptions` names it. */
		game: string;
		onChoose: (game: string) => void;
	}
	let { game, onChoose }: Props = $props();

	/** The category picked here, kept while it lists the game (a room vote can change it). */
	let pickedCategory = $state<string | undefined>();
	const category = $derived(
		pickedCategory !== undefined && gameOptions(pickedCategory).some((o) => o.value === game)
			? pickedCategory
			: categoryOfGame(game)
	);
	/** What is typed over the list of games (Trevor, 2026-12-24: "add search bar for new game"). */
	let search = $state('');

	/** A search starts from every game, not the category showing; one picked after narrows it. */
	function searchGames(words: string) {
		if (words && !search) pickedCategory = ALL_GAMES;
		search = words;
	}
	/** Enter picks the first game found. */
	function pickFound() {
		const [found] = search.trim() ? gameOptions(category, search) : [];
		if (found) onChoose(found.value);
	}
	function chooseCategory(next: string) {
		pickedCategory = next;
		const list = gameOptions(next);
		const first = gameOptions(next, search)[0] ?? list[0];
		if (!list.some((o) => o.value === game) && first) onChoose(first.value);
	}
</script>

<SearchField
	label={t('modes.game.search')}
	placeholder={t('modes.game.search')}
	value={search}
	oninput={searchGames}
	oncommit={pickFound}
	testid="new-game-search"
/>
<Select
	label={t('modes.game.category')}
	hideLabel
	value={category}
	options={categoryOptions()}
	onChange={chooseCategory}
	testid="new-game-category"
/>
<div class="game-list">
	<ChoiceGroup
		label={t('modes.game')}
		hideLabel
		layout="list"
		value={game}
		options={gameOptions(category, search)}
		none={{ icon: 'search', text: t('none.games') }}
		onChange={onChoose}
		testid="new-game-games"
	>
		{#snippet item(option)}
			<!-- The chosen line names the chosen game, as the drop-down did. -->
			<span data-game-name data-testid={option.value === game ? 'new-game-game' : undefined}
				>{option.label}</span
			>
			{#if needsNoStoryteller(option.value)}<span class="no-storyteller"
					>{t('modes.game.noStoryteller')}</span
				>{/if}
		{/snippet}
	</ChoiceGroup>
</div>

<style>
	.no-storyteller {
		margin-inline-start: var(--space-1);
		color: var(--on-surface-muted);
		font-size: 0.85rem;
	}
	/* Room for a few games; a longer list scrolls in its box, so nothing below moves. */
	.game-list {
		--choice-list-height: calc(
			4.5 * (var(--tap-target) + 1px)
		); /* px-ok: the list's 1px rules between lines */
	}
</style>
