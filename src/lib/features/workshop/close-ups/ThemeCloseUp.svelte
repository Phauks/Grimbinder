<script lang="ts">
	import { DEFAULT_STYLES } from '#lib/core/themes/styles.ts';
	import type { ThemeFile } from '#lib/core/themes/theme-file.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { fontStack, loadFont } from '#lib/ui/fonts/catalogue.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { showLook } from '#lib/ui/themes/look.ts';
	import { themeColours } from '#lib/ui/themes/screen-theme.svelte.ts';
	import { themeOfFile } from '#lib/ui/themes/shared-theme.ts';
	import BoardCloseUp from './BoardCloseUp.svelte';
	import CloseUpStage from './CloseUpStage.svelte';
	import { PLAYERS, sampleSeats } from './sample.ts';

	/** A theme on a game: the board, with the pane beside it. */
	let { file }: { file: ThemeFile } = $props();
	const theme = $derived(themeOfFile(file));
	showLook(() => ({ ...DEFAULT_STYLES, ...theme.styles }));
	$effect(() => void loadFont(theme.fonts.body));
</script>

<div
	class="theme"
	data-board-colours
	style="{themeColours(theme)}; --font-control: {fontStack(theme.fonts.control)}"
	style:font-family={fontStack(theme.fonts.body)}
	style:color-scheme={theme.colorScheme}
>
	<CloseUpStage>
		{#snippet children(unit)}
			<div class="game">
				<div class="board"><BoardCloseUp seats={sampleSeats()} unit={unit * 0.8} /></div>
				<div class="pane">
					<strong>{t('workshop.closeUp.night')}</strong>
					<div class="panel">
						<span>{t('workshop.closeUp.wakes')}</span>
						<span class="selected">{PLAYERS[0]}</span>
					</div>
					<Button variant="accent">{t('groups.next')}</Button>
				</div>
			</div>
		{/snippet}
	</CloseUpStage>
</div>

<style>
	.theme {
		position: absolute;
		inset: 0;
		background: var(--page-background);
		color: var(--on-surface);
	}
	.game {
		display: grid;
		grid-template-columns: 1.6fr 1fr;
		height: 100%;
	}
	.board {
		position: relative;
	}
	.pane {
		display: grid;
		align-content: center;
		gap: var(--space-3);
		padding: var(--space-3);
		border-inline-start: var(--card-border);
		background: var(--surface);
	}
	strong {
		color: var(--heading);
		font-size: 1.15rem;
	}
	.panel {
		display: grid;
		gap: var(--space-2);
		padding: var(--space-3);
		border: var(--card-border);
		border-radius: var(--card-radius);
		background: var(--surface-raised);
		font-size: 0.9rem;
	}
	.selected {
		padding: var(--space-2);
		border-radius: var(--radius-md);
		background: var(--surface-selected);
	}
</style>
