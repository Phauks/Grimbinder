<script lang="ts">
	import type { ShownStat } from './stats-room.ts';

	/**
	 * A player's stats (lives, money) under their name on the board and on players' grims
	 * (Trevor, 2026-12-24: "Under each name on the board"), two to a row. The seat's own button
	 * says them in words, so they are only drawn here. Its sizes are stats-room.ts's, which keeps
	 * room for them. `press` gives the pill a finger's room of its own, where pressing it changes
	 * the numbers.
	 */
	interface Props {
		stats: readonly ShownStat[];
		press?: boolean;
		/** The name has pronouns under it, so the stats sit lower. */
		lowered?: boolean;
	}

	let { stats, press = false, lowered = false }: Props = $props();
</script>

{#if stats.length}
	<span
		class="stats"
		class:press
		class:lowered
		class:pairs={stats.length > 2}
		data-testid="seat-stats"
	>
		{#each stats as { id, icon, value } (id)}<span
				class="stat"
				data-stat={id}
				data-zero={value === 0 ? '' : undefined}><span class="icon">{icon}</span>{value}</span
			>{/each}
	</span>
{/if}

<style>
	.stats {
		position: absolute;
		top: calc(100% + (7% * var(--name-scale, 1)) + (100% * var(--name-offset, 0)));
		left: 50%;
		translate: -50% 0;
		display: flex;
		gap: 0 0.55em;
		padding: 0.12em 0.6em;
		border: 1px solid var(--border); /* px-ok: a hairline edge */
		border-radius: 1em;
		background: var(--surface-raised);
		color: var(--on-surface);
		font: 700 max(calc(var(--size) * 0.155), 0.65rem) / 1.35 var(--font-control);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	.stats.lowered {
		top: calc(100% + (17.5% * var(--name-scale, 1)) + (100% * var(--name-offset, 0)));
	}
	.stats.pairs {
		display: grid;
		grid-template-columns: auto auto;
	}
	.stat {
		display: inline-flex;
		align-items: center;
		gap: 0.22em;
	}
	.icon {
		font-size: 0.92em;
	}
	/* None left: greyed, as a used ghost vote is; the 0 says it without the colour. */
	.stat[data-zero] {
		color: var(--on-surface-muted);
	}
	.stat[data-zero] .icon {
		filter: grayscale(1);
		opacity: 0.6;
	}
	/* A finger's room, up over the name: below it are the next seat and the reminders. */
	.press::after {
		content: '';
		position: absolute;
		inset: auto 0 -0.3em;
		height: var(--tap-target);
	}
</style>
