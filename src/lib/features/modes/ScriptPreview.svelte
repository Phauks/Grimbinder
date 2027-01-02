<script lang="ts">
	import type { LoadedScript } from '#lib/core/data/index.ts';
	import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
	import type { PublicRule } from '#lib/core/sync/public-projection.ts';
	import ScriptCopy from '#lib/features/player/ScriptCopy.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import HowToWin from './HowToWin.svelte';

	/** New game's Script preview: the players' copy of each script the game is played with. */
	interface Props {
		scripts: readonly LoadedScript[];
		players: number;
		ruleset: Ruleset;
		rules: readonly PublicRule[];
		modeWins: readonly { name: string; text: string }[];
	}
	let { scripts, players, ruleset, rules, modeWins }: Props = $props();
</script>

{#each scripts as script, i (i)}
	{#if scripts.length > 1}<h3>{t('modes.townScript', { number: i + 1 })}</h3>{/if}
	<!-- New game already shows the player counts beside the settings. -->
	<!-- The name above the author, as players see it (Trevor, 2026-10-24). The sheet's background
	     is every script's, so it is chosen in Settings and on a script's own page, not here. -->
	<ScriptCopy {script} {players} showBreakdown={false} title backgroundChoice={false} {rules}>
		{#snippet lead()}<HowToWin {script} {ruleset} {modeWins} />{/snippet}
	</ScriptCopy>
{/each}

<style>
	h3 {
		margin: var(--space-3) 0 0;
	}
</style>
