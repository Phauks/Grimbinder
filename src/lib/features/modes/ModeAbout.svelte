<script lang="ts">
	import { rulesetById } from '#lib/core/data/ruleset/index.ts';
	import type { AnyGameFile, GameMode, GameVersion, SpecialRule } from '#lib/core/modes/index.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { customGames } from './custom-games.svelte.ts';
	import { shownAbout } from './own-wording.svelte.ts';
	import AboutRows from './AboutRows.svelte';

	/**
	 * A mode's About (Trevor, 2026-10-18: "an about section that describes each game mode ...
	 * information about authorship"): its description, authors and sources. One component for
	 * New game and the inspector. A built-in description waits for Trevor's approval (approved-about.ts); authors show
	 * only where a source names them. `compact` keeps each row but the description to one line.
	 */
	interface Props {
		/** A game mode, a special rule or a game of one's own: all carry the same About. */
		mode: GameMode | SpecialRule | AnyGameFile;
		compact?: boolean;
	}

	let { mode, compact = false }: Props = $props();

	/** "Werewolf, version 1", and the app's own version when the file was written for another. */
	function gameLine(game: GameVersion): string {
		const ruleset = rulesetById(game.id);
		if (!ruleset) return customGames.all.find((g) => g.id === game.id)?.name ?? game.id;
		return game.version === ruleset.version
			? t('modes.gameVersion', { game: ruleset.name, version: game.version })
			: t('modes.gameVersionNow', {
					game: ruleset.name,
					version: game.version,
					current: ruleset.version
				});
	}
</script>

<AboutRows
	description={mode.kind === 'game' ? mode.about : shownAbout(mode)}
	authors={mode.authors}
	sources={mode.sources}
	{compact}
	testid="mode-about"
>
	{#if !compact && mode.kind !== 'game'}
		<!-- The games it is written for, each at the version of its rules (Trevor, 2026-12-17). -->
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
