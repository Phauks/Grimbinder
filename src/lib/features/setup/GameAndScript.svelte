<script lang="ts">
	import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
	import { scriptLogo, type LoadedScript } from '#lib/core/data/index.ts';
	import type { Game } from '#lib/core/model/index.ts';
	import ScriptName from '#lib/features/scripts/ScriptName.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';

	/**
	 * The top of Character selection's Game card: the game, then its script, a label and its
	 * value a row each (Trevor, 2026-12-17: "we need to denote game separate from script"). Both values are
	 * script name rows, so the game's name lines up with the script's after the logo's place.
	 */
	interface Props {
		game: Game | undefined;
		/** The game's script, once its characters are read. */
		script: LoadedScript | undefined;
	}

	let { game, script }: Props = $props();
	const gameName = $derived(game ? rulesetOf(game.script).name : undefined);
</script>

<span class="game-and-script"
	><span class="label">{t('setup.game')}</span><ScriptName
		name={gameName}
		testid="setup-game-name"
	/><span class="label">{t('setup.script')}</span>
	<!-- With its logo, as every script's name (Trevor, 2026-10-31). -->
	<ScriptName
		name={script?.name}
		logo={script && scriptLogo(script)}
		testid="setup-script-name"
	/></span
>

<style>
	.game-and-script {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		min-width: 0;
		align-items: center;
		gap: var(--space-1) var(--space-2);
	}
	.label {
		color: var(--on-surface-muted);
	}
</style>
