<script lang="ts">
	import { APP_NAME } from '#lib/core/brand.ts';
	import { onMount } from 'svelte';
	import { isSeatable } from '#lib/core/data/index.ts';
	import { ALL_RULESETS } from '#lib/core/data/ruleset/index.ts';
	import { builderRuleset, DEFAULT_GAME, gameCharacters } from '#lib/core/data/game-characters.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { loadOfficialData, officialData } from '#lib/features/characters/game-data.svelte.ts';
	import InfoTokensPanel from '#lib/features/info-tokens/InfoTokensPanel.svelte';
	import { useGameWords } from '#lib/features/reference/game-words.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';

	onMount(() => void loadOfficialData());
	/**
	 * The game whose characters' cards are listed, first (Trevor, 2026-12-18: the builders and the
	 * Character Analyzer choose their game; Info tokens too).
	 */
	let game = $state(DEFAULT_GAME);
	const gameOptions = ALL_RULESETS.map((r) => ({ value: r.id, label: r.name }));
	useGameWords(() => builderRuleset(game));
	// Until a game's script is open, any of the game's characters can be shown with a card.
	const characters = $derived.by(() => {
		const data = officialData.current;
		return data ? gameCharacters(game, data).filter((c) => isSeatable(c.type)) : [];
	});
</script>

<svelte:head>
	<title>{t('info-tokens.title')} · {APP_NAME}</title>
</svelte:head>

<Page title={t('info-tokens.title')}>
	{#snippet toolbar()}
		<Select
			label={t('info-tokens.game')}
			hideLabel
			value={game}
			options={gameOptions}
			testid="info-tokens-game"
			onChange={(value: string) => (game = value)}
		/>
	{/snippet}
	<InfoTokensPanel {characters} />
</Page>
