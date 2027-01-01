<script lang="ts">
	import type { ThemeFile } from '#lib/core/themes/theme-file.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { fontStack, loadFont } from '#lib/ui/fonts/catalogue.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Collapsible from '#lib/ui/primitives/Collapsible.svelte';
	import Tabs from '#lib/ui/primitives/Tabs.svelte';
	import { DEFAULT_STYLES } from '#lib/core/themes/styles.ts';
	import { showLook } from '#lib/ui/themes/look.ts';
	import { themeColours } from '#lib/ui/themes/screen-theme.svelte.ts';
	import { themeOfFile } from '#lib/ui/themes/shared-theme.ts';
	import BookThumb from './BookThumb.svelte';

	/**
	 * A theme on a small sample of the app, in its own colours, font and styles, before anyone
	 * picks it (Library pane and Workshop page): a page with its tabs and heading, a panel with
	 * text, a chosen row and both kinds of button, a token, a sheet and the book, if it brings one. Nothing in it can be
	 * pressed.
	 */
	let { file }: { file: ThemeFile } = $props();
	const theme = $derived(themeOfFile(file));
	showLook(() => ({ ...DEFAULT_STYLES, ...theme.styles }));
	$effect(() => void loadFont(theme.fonts.body));
</script>

<div
	class="sample"
	data-board-colours
	data-testid="theme-preview"
	role="img"
	aria-label={t('themes.preview')}
	style="{themeColours(theme)}; --font-control: {fontStack(theme.fonts.control)}"
	style:font-family={fontStack(theme.fonts.body)}
	style:color-scheme={theme.colorScheme}
	inert
>
	<Tabs
		tabs={[
			{ value: 'one', label: t('themes.sampleTabOne') },
			{ value: 'two', label: t('themes.sampleTabTwo') }
		]}
	/>
	<Collapsible title={t('themes.sampleHeading')} pinned={false}>
		{#snippet aside()}<span class="token"></span>{/snippet}
		{@render page()}
	</Collapsible>
</div>

{#snippet page()}
	<div class="panel">
		<span>{t('themes.sampleText')}</span>
		<span class="muted">{t('themes.sampleMuted')}</span>
		<span class="selected">{t('themes.sampleSelected')}</span>
		<div class="buttons">
			<Button variant="accent">{t('themes.sampleMain')}</Button>
			<Button>{t('themes.sampleButton')}</Button>
		</div>
	</div>
	<div class="sheet">{t('themes.sampleSheet')}</div>
	{#if theme.book}<div class="book" data-testid="theme-preview-book">
			<BookThumb {...theme.book} />
		</div>{/if}
{/snippet}

<style>
	.sample {
		display: grid;
		gap: var(--space-3);
		padding: var(--space-3);
		border: var(--card-border);
		border-radius: var(--card-radius);
		background: var(--page-background);
		color: var(--on-surface);
	}
	.token {
		width: 2.5em;
		height: 2.5em;
		border: 0.2em solid var(--token-rim);
		border-radius: 50%;
		background: radial-gradient(
			circle,
			var(--token-flower-centre) 14%,
			var(--token-flower) 16% 34%,
			var(--token-face) 36%
		);
	}
	.panel {
		display: grid;
		gap: var(--space-2);
		padding: var(--space-3);
		border: var(--card-border);
		border-radius: var(--card-radius);
		background: var(--surface-raised);
	}
	.muted {
		color: var(--on-surface-muted);
	}
	.selected {
		padding: var(--space-2);
		border-radius: var(--radius-md);
		background: var(--surface-selected);
	}
	.buttons {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
	.book {
		width: calc(9 * var(--u));
		margin-top: var(--space-3);
	}
	.sheet {
		margin-top: var(--space-3);
		padding: var(--space-2) var(--space-3);
		border-radius: var(--card-radius);
		background: var(--sheet);
		color: var(--on-sheet);
	}
</style>
