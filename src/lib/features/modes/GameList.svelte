<script lang="ts">
	import { openSearch } from '#lib/features/workshop/search-kind.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import SearchField from '#lib/ui/primitives/SearchField.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import { ALL_GAMES, categoryOptions, gameOptions } from './game-choice.ts';
	import type { GameFinding } from './game-finding.ts';
	import GameLine from './GameLine.svelte';

	/**
	 * New game's list of games, which only finds one (plan M272; Trevor, 2027-01-02, picked "A: List
	 * beside the game"): a search and a category (Trevor, 2026-12-18), each game with its picture,
	 * and more of them from the Workshop (Trevor, 2026-12-23: games are Workshop items). What the
	 * chosen game is and how it is set up is on its page (GamePage).
	 */
	interface Props {
		/** The chosen game, as `gameOptions` names it. */
		game: string;
		finding: GameFinding;
		/** How many are in the Room, for the games they are too few to play; 0 when not known. */
		people?: number;
		/** The chosen game's page isn't beside the list, so pressing the game again opens it. */
		alone: boolean;
		onChoose: (game: string) => void;
	}
	let { game, finding = $bindable(), people, alone, onChoose }: Props = $props();

	// The one chosen elsewhere (a room vote, a game alike) is always in the list.
	const category = $derived(
		gameOptions(finding.category).some((o) => o.value === game) || finding.over === game
			? finding.category
			: ALL_GAMES
	);

	/** A search starts from every game, not the category showing; one picked after narrows it. */
	function searchGames(words: string) {
		finding = {
			search: words,
			category: words && !finding.search ? ALL_GAMES : category,
			over: game
		};
	}
	/** Enter picks the first game found. */
	function pickFound() {
		const [found] = finding.search.trim() ? gameOptions(category, finding.search) : [];
		if (found) onChoose(found.value);
	}

	/** Opens on the chosen game, however far down it is. */
	function showChosen(list: HTMLElement) {
		const chosen = list.querySelector<HTMLElement>('[data-part="item"][data-state="checked"]');
		const box = chosen?.parentElement;
		if (chosen && box)
			box.scrollTop = chosen.offsetTop - (box.clientHeight - chosen.offsetHeight) / 2;
	}
</script>

<div class="games" data-testid="new-game-list">
	<div class="find">
		<SearchField
			label={t('modes.game.search')}
			placeholder={t('modes.game.search')}
			value={finding.search}
			oninput={searchGames}
			oncommit={pickFound}
			testid="new-game-search"
		/>
		<Select
			label={t('modes.game.category')}
			hideLabel
			value={category}
			options={categoryOptions()}
			onChange={(next) => (finding = { ...finding, category: next, over: game })}
			testid="new-game-category"
		/>
	</div>
	<div class="list" {@attach showChosen}>
		<ChoiceGroup
			label={t('modes.game')}
			hideLabel
			layout="list"
			value={game}
			options={gameOptions(category, finding.search)}
			none={{ icon: 'search', text: t('none.games') }}
			clearable={alone}
			onChange={(next) => onChoose(next || game)}
			testid="new-game-games"
		>
			{#snippet item(option)}
				<GameLine game={option.value} name={option.label} chosen={option.value === game} {people} />
			{/snippet}
		</ChoiceGroup>
	</div>
	<div class="get">
		<Button variant="quiet" icon="search" onclick={() => openSearch('game')}
			>{t('modes.game.find')}</Button
		>
	</div>
</div>

<style>
	.games {
		display: grid;
		grid-template: auto minmax(0, 1fr) auto / minmax(0, 1fr);
		min-height: 0;
	}
	.find {
		display: grid;
		gap: var(--space-2);
		padding: var(--space-3) var(--space-4);
	}
	/* The games alone scroll, edge to edge, between what finds them and what gets more. */
	.list {
		min-height: 0;
		--choice-list-height: 100%;
		--choice-list-side: 0;
		--choice-list-radius: 0;
		--choice-list-inset: var(--space-4);
	}
	.list > :global([data-scope='radio-group'][data-part='root']) {
		height: 100%;
	}
	.list :global(.options) {
		position: relative;
	}
	.get {
		display: grid;
		padding: var(--space-2) var(--space-4);
	}
</style>
