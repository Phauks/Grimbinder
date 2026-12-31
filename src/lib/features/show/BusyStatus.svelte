<script lang="ts">
	import type { Game } from '#lib/core/model/index.ts';
	import { seatName } from '#lib/features/game/seat-label.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import type { BusyNight } from './busy-night.svelte.ts';

	/**
	 * How the cards everyone was given stand (plan M236): who is still to answer or close theirs,
	 * and before the first one tonight, who has no device to get one. One line that is always
	 * there, so nothing moves as answers come in.
	 */
	interface Props {
		busy: BusyNight;
		game: Game;
	}

	let { busy, game }: Props = $props();

	const round = $derived(busy.round);
	const total = $derived(round.total || game.seating.length);
	const missing = $derived(
		round.total ? round.waiting : game.seating.filter((s) => !busy.devices.includes(s))
	);
	const count = $derived(total - missing.length);
</script>

<p role="status" data-testid="busy-status">
	<strong
		>{t(round.total ? (round.asked ? 'busy.answered' : 'busy.closed') : 'busy.devices', {
			count,
			total
		})}</strong
	>
	<!-- Up to two names: more are counted already. -->
	{#if missing.length > 0 && missing.length <= 2}<span
			>{t(round.total ? 'busy.waiting' : 'busy.noDevice')}
			{#each missing as seatId (seatId)}<PlayerBadge name={seatName(game, seatId)} />{/each}</span
		>{/if}
</p>

<style>
	p {
		display: flex;
		align-items: center;
		justify-content: space-between;
		/* A name's height, so the first one to wait for moves nothing. */
		min-height: 2rem;
		gap: var(--space-2);
		margin: 0;
		color: var(--on-surface-muted);
		white-space: nowrap;
	}
	strong {
		flex: none;
		color: var(--heading);
	}
	span {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		min-width: 0;
		overflow: hidden;
	}
</style>
