<script lang="ts">
	import type { Game, SeatId } from '#lib/core/model/index.ts';
	import { seatName } from '#lib/features/game/seat-label.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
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
	/** Up to two names; more are counted in the line's start already. */
	const names = (seats: readonly SeatId[]) => seats.map((s) => seatName(game, s)).join(', ');
</script>

<p role="status" data-testid="busy-status">
	<strong
		>{t(round.total ? (round.asked ? 'busy.answered' : 'busy.closed') : 'busy.devices', {
			count,
			total
		})}</strong
	>
	{#if missing.length > 0 && missing.length <= 2}<span
			>{t(round.total ? 'busy.waiting' : 'busy.noDevice', { names: names(missing) })}</span
		>{/if}
</p>

<style>
	p {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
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
		overflow: hidden;
		text-overflow: ellipsis;
	}
</style>
