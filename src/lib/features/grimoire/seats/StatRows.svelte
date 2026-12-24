<script lang="ts">
	import type { SeatId } from '#lib/core/model/index.ts';
	import { playerStatsOf, statOf } from '#lib/core/model/player-stats.ts';
	import type { Grimoire } from '#lib/features/grimoire/grimoire.svelte.ts';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';

	/**
	 * One player's stats (lives, money), a drop-down each, wherever the Storyteller changes them:
	 * by pressing the numbers under the name (StatsPopover) and on the seat's own sheet. Nothing
	 * in a game that keeps none.
	 */
	interface Props {
		grimoire: Grimoire;
		seatId: SeatId;
	}

	let { grimoire, seatId }: Props = $props();

	const seat = $derived(grimoire.game.seats[seatId]);
	const stats = $derived(seat ? playerStatsOf(grimoire.game) : []);
	const uid = $props.id();
</script>

{#each stats as stat (stat.id)}
	<div class="stat">
		<span class="name" id="{uid}-{stat.id}"
			><span class="icon" aria-hidden="true">{stat.icon}</span>{stat.name}</span
		>
		<NumberSelect
			label={stat.name}
			labelledBy="{uid}-{stat.id}"
			max={stat.most}
			value={statOf(seat, stat)}
			onchange={(value) =>
				grimoire.run({ type: 'SetStats', changes: [{ seatId, stat: stat.id, value }] })}
			testid="stat-{stat.id}"
		/>
	</div>
{/each}

<style>
	.stat {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-4);
		min-height: var(--tap-target);
	}
	.stat > :global(:last-child) {
		width: calc(6 * var(--u));
	}
	.name {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		min-width: 0;
		font-weight: 600;
		overflow-wrap: anywhere;
	}
	.icon {
		font-size: 1.25em;
	}
</style>
