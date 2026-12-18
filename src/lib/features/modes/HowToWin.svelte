<script lang="ts">
	/**
	 * How each team wins, and what may change that, at the top of New game's Script preview
	 * (Trevor, 2026-12-17, picked B: "a win-condition space that showcases how each team wins,
	 * or if special win cons are potentially in play based upon the game or script"). The team
	 * lines come from the game's alignments, the game mode's lines from its own win conditions,
	 * and the characters from the script: those whose rules change how a game is won.
	 */
	import type { LoadedScript } from '#lib/core/data/index.ts';
	import type { AlignmentRule, Ruleset, WinCondition } from '#lib/core/data/ruleset/types.ts';
	import { changesWin } from '#lib/core/rules/game-end/changes-win.ts';
	import AbilityText from '#lib/features/characters/AbilityText.svelte';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Collapsible from '#lib/ui/primitives/Collapsible.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';

	interface Props {
		script: LoadedScript;
		ruleset: Ruleset;
		/** The game mode's and special rules' own win conditions, by the mode or rule's name. */
		modeWins?: readonly { name: string; text: string }[];
	}
	let { script, ruleset, modeWins = [] }: Props = $props();

	type Alignment = AlignmentRule;
	type Win = WinCondition;

	const typeName = (id: string) => ruleset.types.find((type) => type.id === id)?.one ?? id;

	/** The type another team must kill to win: the one this team needs alive (BotC: the Demon). */
	function keptAlive(team: Alignment): string | undefined {
		for (const other of ruleset.alignments)
			if (other.id !== team.id)
				for (const win of other.win) if ('eliminatedTag' in win) return win.eliminatedTag;
	}

	function sentence(team: Alignment, win: Win): string {
		if ('eliminatedTag' in win)
			return t('modes.howToWin.eliminated', { type: typeName(win.eliminatedTag) });
		if ('aliveAtMost' in win) {
			const kept = keptAlive(team);
			return kept
				? t('modes.howToWin.aliveAtMostWith', {
						count: win.aliveAtMost,
						type: typeName(kept)
					})
				: t('modes.howToWin.aliveAtMost', { count: win.aliveAtMost });
		}
		return t('modes.howToWin.matchesOthers');
	}

	const changers = $derived(script.characters.filter((c) => changesWin(c.rules?.gameEnd)));
	const names = $derived(script.characters.map((c) => c.name));
</script>

<div class="how-to-win" data-testid="how-to-win">
	<Collapsible title={t('modes.howToWin')} storageKey="how-to-win" band="fill">
		<dl class="lines">
			{#each ruleset.alignments as team (team.id)}
				<div class="line">
					<dt class={team.id}>{team.name}</dt>
					<dd>{team.win.map((win) => sentence(team, win)).join(' ')}</dd>
				</div>
			{/each}
			{#each modeWins as win (win.name)}
				<div class="line" data-testid="how-to-win-mode">
					<dt>{win.name}</dt>
					<dd>{win.text}</dd>
				</div>
			{/each}
		</dl>
		<h3 class="sub">{t('modes.howToWin.characters')}</h3>
		{#if changers.length}
			<ul class="characters" data-testid="how-to-win-characters">
				{#each changers as c (c.id)}
					<li>
						<CharacterPiece template="row" character={c} info>
							{#snippet abilityText()}<AbilityText text={c.ability} {names} />{/snippet}
						</CharacterPiece>
					</li>
				{/each}
			</ul>
		{:else}
			<NoneState />
		{/if}
	</Collapsible>
</div>

<style>
	.how-to-win {
		margin-block: var(--space-2);
	}
	.lines {
		display: grid;
		margin: 0;
	}
	.line {
		display: grid;
		grid-template-columns: minmax(6rem, 1fr) minmax(0, 3fr);
		gap: var(--space-3);
		padding: var(--space-2) 0;
		border-bottom: var(--card-border);
	}
	dt {
		font-family: var(--font-control);
		font-weight: var(--font-control-weight);
	}
	dt.good {
		color: var(--good-text);
	}
	dt.evil {
		color: var(--evil-text);
	}
	dd {
		margin: 0;
	}
	.sub {
		margin: var(--space-2) 0 var(--space-1);
		font-size: 1rem;
		color: var(--on-surface-muted);
	}
	.characters {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--space-2);
	}
	.characters li + li {
		padding-top: var(--space-2);
		border-top: var(--card-border);
	}
</style>
