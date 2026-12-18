<script lang="ts">
	import { APP_NAME } from '#lib/core/brand.ts';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import { isSeatable } from '#lib/core/data/index.ts';
	import { ALL_RULESETS } from '#lib/core/data/ruleset/index.ts';
	import { builderRuleset, gameCharacters } from '#lib/core/data/game-characters.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { loadOfficialData, officialData } from '#lib/features/characters/game-data.svelte.ts';
	import InfoTokensPanel from '#lib/features/info-tokens/InfoTokensPanel.svelte';
	import { infoTokenSets } from '#lib/features/info-tokens/info-token-sets.svelte.ts';
	import {
		keepInfoTokensGame,
		storedInfoTokensGame
	} from '#lib/features/info-tokens/info-tokens-game.ts';
	import { useGameWords } from '#lib/features/reference/game-words.svelte.ts';
	import { keepSearchKind } from '#lib/features/workshop/search-kind.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';

	onMount(() => void loadOfficialData());
	/**
	 * The game whose cards are listed, first (Trevor, 2026-12-18: the builders and the
	 * Character Analyzer choose their game; Info tokens too), as it was last.
	 */
	let game = $state(storedInfoTokensGame());
	const gameOptions = ALL_RULESETS.map((r) => ({ value: r.id, label: r.name }));
	useGameWords(() => builderRuleset(game));
	// Until a game's script is open, any of the game's characters can be shown with a card.
	const characters = $derived.by(() => {
		const data = officialData.current;
		return data ? gameCharacters(game, data).filter((c) => isSeatable(c.type)) : [];
	});

	/**
	 * The game's info token sets, any number in play at once (Trevor, 2026-12-18: "botc has
	 * default cards, but you can also add custom ones"; picked A, a Card sets drop-down).
	 */
	const setOptions = $derived(
		infoTokenSets.forGame(game).map((set) => ({
			value: set.id,
			label: set.name,
			description: [
				set.author,
				t('info-tokens.setCards', { count: set.cards.length })
			]
				.filter(Boolean)
				.join(' · ')
		}))
	);
	const inPlay = $derived(infoTokenSets.inPlay(game).map((set) => set.id));

	/** Search, showing the Workshop's info token sets. */
	function findSets() {
		keepSearchKind('info-tokens');
		void goto(resolve('/scripts'));
	}
</script>

<svelte:head>
	<title>{t('info-tokens.title')} · {APP_NAME}</title>
</svelte:head>

<Page title={t('info-tokens.title')}>
	{#snippet toolbar()}
		<div class="choose">
			<Select
				label={t('info-tokens.game')}
				hideLabel
				value={game}
				options={gameOptions}
				testid="info-tokens-game"
				onChange={(value: string) => {
					game = value;
					keepInfoTokensGame(value);
				}}
			/>
			<Select
				label={t('info-tokens.sets')}
				hideLabel
				multiple
				values={inPlay}
				options={setOptions}
				placeholder={t('info-tokens.setsNone')}
				testid="info-tokens-sets"
				onValuesChange={(ids: string[]) => infoTokenSets.setInPlay(game, ids)}
				action={{ value: 'find', label: t('info-tokens.setsFind'), run: findSets }}
			/>
		</div>
	{/snippet}
	<InfoTokensPanel {characters} {game} />
</Page>

<style>
	/* Game, then its card sets, side by side while they fit; each on its own line on a phone. */
	.choose {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr));
		gap: var(--space-2);
		inline-size: 100%;
	}
</style>
