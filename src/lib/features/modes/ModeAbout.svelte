<script lang="ts">
	import type { AnyGameFile, GameMode, SpecialRule } from '#lib/core/modes/index.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { gameLine } from './game-fit.ts';
	import { shownAbout } from './shown-about.ts';
	import AboutRows from './AboutRows.svelte';

	/**
	 * A mode's About (Trevor, 2026-10-18: "an about section that describes each game mode ...
	 * information about authorship"): its description, authors and sources. One component for
	 * New game and the inspector. Authors show
	 * only where a source names them. `compact` keeps each row but the description to one line.
	 */
	interface Props {
		/** A game mode, a special rule or a game of one's own: all carry the same About. */
		mode: GameMode | SpecialRule | AnyGameFile;
		compact?: boolean;
	}

	let { mode, compact = false }: Props = $props();
</script>

<AboutRows
	description={mode.kind === 'game' ? mode.about : shownAbout(mode)}
	authors={mode.authors}
	sources={mode.sources}
	{compact}
	testid="mode-about"
>
	{#if !compact && mode.kind !== 'game'}
		<!-- The games it is written for (Trevor, 2026-12-17). -->
		<div class="row">
			<dt>{t('modes.games')}</dt>
			<dd data-testid="inspect-games">
				{#each mode.games as game (game.id)}<span class="item">{gameLine(game)}</span>{/each}
			</dd>
		</div>
	{/if}
	{#if !compact && 'aliases' in mode && mode.aliases?.length}
		<div class="row">
			<dt>{t('modes.aliases')}</dt>
			<dd>{mode.aliases.join(', ')}</dd>
		</div>
	{/if}
</AboutRows>

<style>
	.item + .item::before {
		content: ', ';
	}
</style>
