<script lang="ts">
	import type { TeamTone } from '#lib/core/data/character-type.ts';
	import type { Alignment } from '#lib/core/data/index.ts';
	import { alignmentLabel, gameTeamTone } from '#lib/features/reference/game-words.svelte.ts';

	/** An alignment in its team's colour, in the game's words ("Good", "Vampires"), or Not set. */
	interface Props {
		alignment: Alignment | undefined;
		/** Words in place of the alignment's name, such as "Good wins". */
		text?: string;
		/** The team's colour in another game than the one on screen (History). */
		tone?: TeamTone;
	}

	let { alignment, text, tone = gameTeamTone(alignment) }: Props = $props();
</script>

<strong class="team" data-team={tone ?? 'neutral'}
	>{text ?? (alignment === undefined ? 'Not set' : alignmentLabel(alignment))}</strong
>

<style>
	.team {
		display: inline-block;
		padding: 0 var(--space-2);
		border-radius: var(--radius-full);
		background: var(--surface-raised);
		color: var(--on-surface);
	}
	.team[data-team='good'] {
		background: var(--good);
		forced-color-adjust: none;
		color: var(--on-good);
	}
	.team[data-team='evil'] {
		background: var(--evil);
		forced-color-adjust: none;
		color: var(--on-evil);
	}
	.team[data-team^='team-'] {
		background: var(--team);
		forced-color-adjust: none;
		color: var(--on-team);
	}
</style>
