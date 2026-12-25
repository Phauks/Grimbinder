<script lang="ts">
	import type { PublicBlock } from '#lib/core/sync/public-history.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import type { SeatPoint } from '#lib/ui/seating/seat-layout.ts';
	import { reachBelow, type StatsRoom } from '#lib/ui/seating/stats-room.ts';

	/**
	 * Who is on the block, on their seat for as long as they are: a ring round the token and a
	 * tag with their votes under its name and stats (Trevor, 2026-12-24: it "disappears while votes are
	 * being tallied"). It lies on the board and takes no taps.
	 */
	interface Props {
		block: PublicBlock | undefined;
		seats: readonly { seatId: string }[];
		/** Each seat's place, in the order of `seats`, in percent of the board. */
		points: readonly (SeatPoint | undefined)[];
		/** A token's width in px. */
		size: number;
		/** The board's width in px: the tag keeps inside it. */
		width: number;
		/** What each seat's stats take under its name, in a game that keeps some. */
		stats: StatsRoom;
	}
	let { block, seats, points, size, width, stats }: Props = $props();
	const point = $derived(block && points[seats.findIndex((s) => s.seatId === block.seatId)]);
	/** How far the seat's stats reach under its token, in px. */
	const below = $derived(Math.max(reachBelow(size, stats) - size / 2, 0));
	let tag = $state(0);
	const shift = $derived.by(() => {
		if (!point) return 0;
		const middle = (point.x / 100) * width;
		return Math.max(tag / 2 - middle, 0) - Math.max(middle + tag / 2 - width, 0);
	});
</script>

{#if block && point}
	<span
		class="ring"
		aria-hidden="true"
		style:left="{point.x}%"
		style:top="{point.y}%"
		style:--size="{size}px"
	></span>
	<span
		class="seat"
		style:left="{point.x}%"
		style:top="{point.y}%"
		style:--size="{size}px"
		data-testid="on-the-block"
		data-seat={block.seatId}
	>
		<span class="tag" bind:clientWidth={tag} style:--shift="{shift}px" style:--below="{below}px"
			>{t('nomination-vote.log.result.on-the-block')}<CountBadge count={block.votes} /></span
		>
	</span>
{/if}

<style>
	.ring,
	.seat {
		position: absolute;
		inline-size: var(--size);
		block-size: var(--size);
		translate: -50% -50%;
		pointer-events: none;
	}
	/* On the board's floor, under the seat and its marks. */
	.ring {
		border-radius: 50%;
		box-shadow: 0 0 0 calc(0.3 * var(--u)) var(--on-surface);
	}
	.seat {
		z-index: var(--z-above-2);
	}
	.tag {
		position: absolute;
		inset-block-start: calc(100% + var(--below) + 0.4 * var(--u));
		inset-inline-start: calc(50% + var(--shift));
		translate: -50% 0;
		display: flex;
		align-items: center;
		gap: 0.3em;
		padding: 0.2em 0.3em 0.2em 0.7em;
		border-radius: var(--radius-full);
		background: var(--on-surface);
		box-shadow: var(--shadow);
		color: var(--surface);
		font-size: 0.75rem;
		font-weight: 700;
		line-height: calc(1.2 * var(--line-spacing));
		white-space: nowrap;
	}
</style>
