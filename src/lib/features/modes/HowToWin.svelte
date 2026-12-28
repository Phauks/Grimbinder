<script lang="ts">
	/**
	 * How each team wins, and what may change that, at the top of New game's Script preview
	 * (Trevor, 2026-12-17, picked B: "a win-condition space that showcases how each team wins,
	 * or if special win cons are potentially in play based upon the game or script"). The team
	 * lines come from the game's alignments, the game mode's lines from its own win conditions,
	 * and the characters from the script: those whose rules change how a game is won.
	 */
	import { teamTone, type TeamTone } from '#lib/core/data/character-type.ts';
	import { emojiIcon } from '#lib/core/data/icons.ts';
	import { imageColourFor } from '#lib/core/data/image-colour.ts';
	import type { LoadedScript } from '#lib/core/data/index.ts';
	import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
	import { changesWin } from '#lib/core/rules/game-end/changes-win.ts';
	import AbilityText from '#lib/features/characters/AbilityText.svelte';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import { colouredIcon } from '#lib/features/characters/coloured-icon.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Collapsible from '#lib/ui/primitives/Collapsible.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { teamWins } from './win-words.ts';

	interface Props {
		script: LoadedScript;
		ruleset: Ruleset;
		/** The game mode's and special rules' own win conditions, by the mode or rule's name. */
		modeWins?: readonly { name: string; text: string }[];
	}
	let { script, ruleset, modeWins = [] }: Props = $props();

	const changers = $derived(
		script.characters.filter((c) => changesWin(c.rules?.gameEnd, c.rules?.linkedDeath))
	);
	const names = $derived(script.characters.map((c) => c.name));

	/** The face on a team's card, in the team's colour as a character's picture is. */
	const FACES: Record<string, string> = {
		good: 'smiling-face-with-halo',
		evil: 'smiling-face-with-horns'
	};
	function teamPicture(team: string, tone: TeamTone | undefined): string {
		const face = emojiIcon(FACES[team] ?? 'shield');
		const colour = imageColourFor({ colour: 'team', strength: 1 }, team, tone);
		return colour ? colouredIcon(face, colour) : face;
	}
</script>

<div class="how-to-win" data-testid="how-to-win">
	<Collapsible title={t('modes.winConditions')} storageKey="how-to-win" band="fill">
		<h3 class="sub">{t('modes.howToWin.normal')}</h3>
		<!-- Each team as a character's card, so the two read like the list under them
		     (Trevor, 2026-12-28). -->
		<ul class="characters">
			{#each ruleset.alignments as team (team.id)}
				{@const tone = teamTone(team.id, ruleset)}
				<li data-testid="how-to-win-team">
					{#snippet picture()}<img
							class="team-picture"
							src={teamPicture(team.id, tone)}
							alt=""
							draggable="false"
						/>{/snippet}
					<CharacterPiece
						template="row"
						marker={{ name: team.name, team: tone ?? 'neutral', picture }}
					>
						{#snippet abilityText()}<AbilityText text={teamWins(ruleset, team)} {names} />{/snippet}
					</CharacterPiece>
				</li>
			{/each}
		</ul>
		<h3 class="sub">{t('modes.howToWin.special')}</h3>
		{#if modeWins.length}
			<dl class="lines">
				{#each modeWins as win (win.name)}
					<div class="line" data-testid="how-to-win-mode">
						<dt>{win.name}</dt>
						<dd>{win.text}</dd>
					</div>
				{/each}
			</dl>
		{/if}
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
		{:else if !modeWins.length}
			<NoneState icon="yourCharacter" text={t('none.characters')} />
		{/if}
	</Collapsible>
</div>

<style>
	/* In a pane whose top is the sheet's (`--sheet-top`), no space over it that scrolls off first. */
	.how-to-win {
		margin-block: var(--sheet-top, var(--space-2)) var(--space-2);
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
	dd {
		margin: 0;
	}
	/* A character row's picture, which its ring sizes only for its own. */
	.team-picture {
		width: 88%;
		height: 88%;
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
