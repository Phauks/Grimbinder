<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { TeamTone } from '#lib/core/data/character-type.ts';

	/**
	 * One of the day's counts as a filled badge, the number on top (Trevor, 2026-10-19), shared by
	 * the Storyteller's day counts and the players' Today sheet so both look the same. With
	 * `onclick` it opens how the count was worked out; without, it only shows.
	 */
	interface Props {
		kind: 'alive' | 'team' | 'ghost' | 'votes';
		/** For `team`: the colour the team wears; none for one its game's file gives no colour. */
		tone?: TeamTone;
		/** The count in words: its accessible name and tooltip. */
		label: string;
		testid?: string;
		onclick?: () => void;
		/** Its seats marked on the board (count-highlight): ringed, as a toggle that is on. */
		pressed?: boolean;
		children: Snippet;
	}

	let { kind, tone, label, testid, onclick, pressed, children }: Props = $props();
</script>

{#if onclick}
	<button
		type="button"
		class="badge {kind}"
		data-team={tone}
		data-testid={testid}
		aria-label={label}
		title={label}
		aria-pressed={pressed}
		{onclick}>{@render children()}</button
	>
{:else}
	<span
		class="badge {kind}"
		data-team={tone}
		data-testid={testid}
		role="img"
		aria-label={label}
		title={label}>{@render children()}</span
	>
{/if}

<style>
	.badge {
		display: inline-flex;
		/* Each as wide as its number, the rest shared, so 12/12 is never squeezed (Trevor,
		   2026-11-17: "numbers are squeezed"). */
		flex: 1 1 auto;
		align-items: center;
		justify-content: center;
		gap: var(--space-1);
		box-sizing: border-box;
		min-width: 0;
		min-height: var(--tap-target);
		padding: 0 var(--space-1);
		border: 1px solid var(--surface-selected);
		border-radius: var(--radius-full);
		background: var(--surface-selected);
		color: var(--on-surface);
		font-family: inherit;
		font-size: clamp(0.75rem, 5cqi, 1rem);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	button.badge {
		cursor: pointer;
	}
	button.badge[aria-pressed='true'] {
		border-color: var(--on-surface);
	}
	/* The team counts in their team's colour; a team with none in the muted text's, which shows on
	   any surface, as a night step for no team has. --on-good reads on both teams
	   (badge-colours.test.ts). */
	/* Each team's edge in a lighter tint of its own colour, so it reads on a dark surface with
	   no gold ring (Trevor, 2026-11-17, "Thin same-colour edge"; e2e/button-edges.e2e.ts). */
	.badge.team {
		border-color: var(--on-surface-muted);
		background: var(--on-surface-muted);
		color: var(--surface);
	}
	.badge.team[data-team='good'] {
		border-color: var(--good-text);
		background: var(--good);
		forced-color-adjust: none;
		color: var(--on-good);
	}
	.badge.team[data-team='evil'] {
		border-color: var(--evil-text);
		background: var(--evil);
		forced-color-adjust: none;
		color: var(--on-good);
	}
	.badge.team[data-team^='team-'] {
		border-color: var(--team-text);
		background: var(--team);
		forced-color-adjust: none;
		color: var(--on-team);
	}
	/* Each count in its own colour (Trevor, 2026-10-20: L21). The living are both teams, so
	   half blue, half red; --on-good reads on both halves. */
	.badge.alive {
		border-color: transparent var(--evil-text) transparent var(--good-text);
		background:
			linear-gradient(to right, var(--good) 50%, var(--evil) 50%) padding-box,
			linear-gradient(to right, var(--good-text) 50%, var(--evil-text) 50%) border-box,
			var(--evil);
		forced-color-adjust: none;
		color: var(--on-good);
	}
	/* Ghost votes left in an unused ghost vote's colours (DeadBadge.svelte), inverted: a dark
	   ghost on white (Trevor, 2026-10-22). */
	.badge.ghost {
		border-color: var(--ghost-vote-rim);
		background: var(--ghost-vote);
		color: var(--ghost-vote-badge);
	}
	/* Votes needed in gold; --heading on --surface is a theme contrast pair. */
	.badge.votes {
		border-color: var(--heading);
		background: var(--heading);
		color: var(--surface);
		font-family: var(--font-control);
	}
</style>
