<script lang="ts">
	import type { PublicDay, PublicSeat } from '#lib/core/sync/public-projection.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Collapsible from '#lib/ui/primitives/Collapsible.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';

	/**
	 * The day as the town saw it, in a player's pane (the one game screen's plan, Dec 17 2026:
	 * "Day (what the town was told)"): today's nominations in the order they were made, and who
	 * was executed. Read only, and only what the room sends every phone (PublicDay), so the
	 * Storyteller's player view shows exactly the same. Deaths are on the seats already.
	 */
	interface Props {
		seats: readonly PublicSeat[];
		today: PublicDay;
	}

	let { seats, today }: Props = $props();

	const seatOf = (seatId: string) => seats.find((s) => s.seatId === seatId);
</script>

<!-- A seat by its number, with its player's name badge when it has one. -->
{#snippet who(seatId: string)}
	{@const seat = seatOf(seatId)}
	<span class="who"
		>{#if seat}{t('common.seat', { number: seat.seatNumber })}{#if seat.playerName}
				<PlayerBadge name={seat.playerName} />{/if}{:else}{t('player.day.gone')}{/if}</span
	>
{/snippet}

<div class="player-day" data-testid="player-day">
	<Collapsible
		title={t('player.day.nominations')}
		storageKey="player.day.nominations"
		count={today.nominations.length}
	>
		<ol class="rows" data-testid="player-day-nominations">
			{#each today.nominations as n, i (i)}
				<li>
					{#if n.nominator}{@render who(n.nominator)}{:else}{t('nomination-vote.log.host')}{/if}
					{t('player.day.nominated')}
					{@render who(n.nominee)}
				</li>
			{:else}
				<NoneState as="li" icon="vote" text={t('none.nominations')} />
			{/each}
		</ol>
	</Collapsible>
	<Collapsible
		title={t('day.execution')}
		storageKey="player.day.executions"
		count={today.executions.length}
	>
		<ul class="rows" data-testid="player-day-executions">
			{#each today.executions as seatId, i (i)}
				<li>{@render who(seatId)}</li>
			{:else}
				<NoneState as="li" icon="dead" text={t('none.executions')} />
			{/each}
		</ul>
	</Collapsible>
</div>

<style>
	.player-day {
		display: grid;
		gap: var(--space-2);
	}
	.rows {
		margin: 0;
		padding: var(--space-1) var(--space-2);
		list-style: none;
		display: grid;
		gap: var(--space-1);
	}
	.rows li {
		min-height: var(--tap-target);
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.3em;
		border-bottom: var(--border-width) solid var(--border);
	}
	.who {
		display: inline-flex;
		align-items: center;
		gap: 0.3em;
		min-width: 0;
	}
	.rows li:last-child {
		border-bottom: none;
	}
</style>
