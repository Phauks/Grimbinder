<script lang="ts">
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import RotateSeats from '#lib/features/grimoire/seats/RotateSeats.svelte';
	import PaneFooter from '#lib/ui/layout/PaneFooter.svelte';
	import { canSpread } from '#lib/ui/seating/seat-layout.ts';
	import { sidePane } from '#lib/features/room/side-pane.svelte.ts';
	import { roomHost } from '#lib/features/room/host.svelte.ts';
	import type { SeatArranging } from '#lib/features/board/seat-arranging.svelte.ts';
	import type { Grimoire } from '#lib/features/grimoire/grimoire.svelte.ts';
	import {
		countOff,
		enterSeating,
		leaveSeating,
		letPhonesMove,
		seatingInPane
	} from '#lib/features/grimoire/seats/seating-mode.svelte.ts';

	/**
	 * More's Seats: who sits where, always ready to use (Trevor, 2026-12-23: with Add rule gone
	 * from here, "we can always show the functionality under seating"). Beside the board a seat
	 * is dragged straight away; on a phone Move seats swaps the pane for the board, with the tools
	 * in its top bar (BoardToolbar). A Done is here only when Seating was opened from Character
	 * selection or the bag draw, to go back there. The room map is Session's (PaneRoomMap).
	 */
	interface Props {
		grimoire: Grimoire;
		seatArr: SeatArranging;
		/** Places a new seat on the board. */
		onAddSeat: () => void;
	}

	let { grimoire, seatArr, onAddSeat }: Props = $props();
	const host = roomHost();
	const count = $derived(host.countOff);
	const here = $derived(seatArr.arranging && seatingInPane());

	/** A phone's sheet closes first, so what the item opens or starts is on the board. */
	function act(action: () => void) {
		sidePane.hide();
		action();
	}
</script>

<div class="seats" data-testid="pane-seats">
	<div class="items" {@attach moreGlow}>
		{#if sidePane.beside}
			<p class="hint">{t('room.seating.dragHint')}</p>
		{:else}
			<Button
				variant="accent"
				icon="arrange"
				data-testid="move-seats"
				onclick={() => act(() => enterSeating(seatArr))}>{t('room.seating.move')}</Button
			>
		{/if}
		<div class="turn">
			<span aria-hidden="true">{t('room.seating.rotate')}</span>
			<RotateSeats {grimoire} />
		</div>
		<div class="pair">
			<Button
				variant="quiet"
				icon="spread"
				disabled={!canSpread(grimoire.layout)}
				onclick={() => seatArr.spread()}>{t('room.seating.distribute')}</Button
			>
			<Button variant="quiet" icon="add" onclick={() => act(onAddSeat)}
				>{t('room.seating.addSeat')}</Button
			>
		</div>
		<div class="phones">
			<Toggle
				label={t('room.seating.phonesMove')}
				checked={host.seatingOpen}
				fromRoom
				onChange={letPhonesMove}
			/>
			<Button variant="quiet" icon="countOff" onclick={countOff}
				>{t('room.countOff.title')}{#if count}<span class="count"
						><CountBadge count={count.tokens.length} total={count.size} /></span
					>{/if}</Button
			>
		</div>
	</div>
	{#if here}
		<PaneFooter>
			<span class="spacer"></span>
			<Button
				variant="accent"
				icon="check"
				data-way-back
				onclick={() => leaveSeating(seatArr, grimoire)}>{t('room.map.done')}</Button
			>
		</PaneFooter>
	{/if}
</div>

<style>
	.seats {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-height: 0;
	}
	.items {
		display: grid;
		flex: 1;
		align-content: start;
		gap: var(--space-3);
		min-height: 0;
		padding-inline: var(--pane-gutter, 0rem);
		padding-block: var(--space-1) var(--space-3);
		overflow-y: auto;
	}
	.hint {
		margin: 0;
		color: var(--on-surface-muted);
	}
	.turn {
		display: flex;
		align-items: center;
		justify-content: space-between;
		font-family: var(--font-control);
	}
	.pair {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--space-2);
	}
	.phones {
		display: grid;
		gap: var(--space-2);
		padding-block-start: var(--space-3);
		border-top: 1px solid var(--border);
	}
	.phones :global(.button:has(> .count)) {
		position: relative;
	}
	.count {
		position: absolute;
		top: 0.15em;
		right: 0.15em;
		font-size: 0.75rem;
		pointer-events: none;
	}
	.spacer {
		flex: 1;
	}
</style>
