<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { GameFeatures } from '#lib/core/data/ruleset/features.ts';
	import { featuresHere } from '#lib/features/reference/game-words.svelte.ts';
	import { PLAIN_COLOR_GROUPS } from '#lib/ui/themes/colors.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { preferences } from '#lib/ui/preferences.svelte.ts';
	import Collapsible from '#lib/ui/primitives/Collapsible.svelte';
	import TokenAppearanceSettings from '#lib/features/characters/TokenAppearanceSettings.svelte';
	import BoardBackgroundRows from './sections/BoardBackgroundRows.svelte';
	import BookRows from './sections/BookRows.svelte';
	import BoardRows from './sections/BoardRows.svelte';
	import DiceRows from './sections/DiceRows.svelte';
	import FontPreview from './sections/FontPreview.svelte';
	import ReadingRows from './sections/ReadingRows.svelte';
	import IconsSection from './sections/IconsSection.svelte';
	import ThemeSection from './sections/ThemeSection.svelte';

	/**
	 * The game pane's More > Theme: the settings that change how the board looks, beside the
	 * real board, so it is their preview (Trevor, 2026-11-18: "settings accessible from the game
	 * screen, then they can see the actual changes right away"). Gold bands that open one at a
	 * time, so the list never runs on; each band holds the rows Settings has, from the same
	 * components.
	 */

	const BANDS = [
		'text',
		'background',
		'book',
		'dice',
		'board',
		'characterTokens',
		'reminderTokens',
		'inText',
		'icons',
		'colours'
	] as const;
	interface Props {
		/** Only these bands, for a game whose table shows no more (TableGameScreen); all but the dice by default. */
		bands?: readonly (typeof BANDS)[number][];
		/** What the game has, so its icons and colours are the ones it uses; the board's by default. */
		features?: GameFeatures;
	}

	let { bands = BANDS.filter((name) => name !== 'dice'), features = featuresHere() }: Props =
		$props();

	const tokens = $derived(preferences.current.tokenAppearance);
	const setTokens = (tokenAppearance: typeof tokens) => preferences.update({ tokenAppearance });
</script>

<div class="theme-panel" data-testid="theme-panel">
	{#if bands.includes('text')}
		{@render band('theme-text', t('settings.sectionText'), readingRows)}
	{/if}
	{#if bands.includes('background')}
		{@render band('theme-background', t('settings.theme.background'), background)}
	{/if}
	{#if bands.includes('book')}
		{@render band('theme-book', t('settings.theme.book'), bookRows)}
	{/if}
	{#if bands.includes('dice')}
		{@render band('theme-dice', t('settings.theme.dice'), diceRows)}
	{/if}
	{#if bands.includes('board')}
		{@render band('theme-board', t('settings.theme.board'), board)}
	{/if}
	{#if bands.includes('characterTokens')}
		{@render band('theme-character-tokens', t('settings.theme.characterTokens'), characterTokens)}
	{/if}
	{#if bands.includes('reminderTokens')}
		{@render band('theme-reminder-tokens', t('settings.theme.reminderTokens'), reminderTokens)}
	{/if}
	{#if bands.includes('inText')}
		{@render band('theme-in-text', t('settings.theme.inText'), inText)}
	{/if}
	{#if bands.includes('icons')}
		{@render band('theme-icons', t('settings.theme.icons'), icons)}
	{/if}
	{#if bands.includes('colours')}
		{@render band('theme-colours', t('settings.theme.colours'), colours)}
	{/if}
</div>

{#snippet band(key: string, title: string, body: Snippet)}
	<Collapsible {title} storageKey={key} group="theme-panel" level={3}>
		<div class="rows">{@render body()}</div>
	</Collapsible>
{/snippet}

{#snippet readingRows()}<ReadingRows />{/snippet}
{#snippet background()}<BoardBackgroundRows />{/snippet}
{#snippet bookRows()}<BookRows />{/snippet}
{#snippet diceRows()}<DiceRows />{/snippet}
{#snippet board()}<BoardRows />{/snippet}
{#snippet characterTokens()}
	<TokenAppearanceSettings
		value={tokens}
		theme={preferences.theme}
		onChange={setTokens}
		part="token"
	>
		{#snippet playerFont()}<FontPreview roles={['player']} testid="player-font" />{/snippet}
	</TokenAppearanceSettings>
{/snippet}
{#snippet reminderTokens()}
	<TokenAppearanceSettings
		value={tokens}
		theme={preferences.theme}
		onChange={setTokens}
		part="reminder"
	>
		{#snippet reminderFont()}<FontPreview roles={['reminder']} testid="reminder-font" />{/snippet}
	</TokenAppearanceSettings>
{/snippet}
{#snippet inText()}
	<TokenAppearanceSettings
		value={tokens}
		theme={preferences.theme}
		onChange={setTokens}
		part="inText"
	>
		{#snippet characterFont()}<FontPreview
				roles={['character']}
				testid="character-font"
			/>{/snippet}
	</TokenAppearanceSettings>
{/snippet}
{#snippet icons()}<IconsSection marksFor={features} />{/snippet}
{#snippet colours()}<ThemeSection
		flat
		groups={features.has('characters') ? undefined : PLAIN_COLOR_GROUPS}
	/>{/snippet}

<style>
	.theme-panel {
		display: flex;
		flex-direction: column;
	}
	.rows {
		padding-inline: var(--space-1);
	}
</style>
