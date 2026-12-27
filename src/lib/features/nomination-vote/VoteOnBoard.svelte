<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { SeatId } from '#lib/core/model/index.ts';
	import {
		BEHIND_SCALE,
		handStyle,
		type ClockLook
	} from '#lib/features/nomination-clock/clock-look.ts';
	import type { PlayerName } from '#lib/core/data/index.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import RimPill from '#lib/ui/seating/RimPill.svelte';
	import type { SeatPoint } from '#lib/ui/seating/seat-layout.ts';
	import {
		clockHand,
		nominationArrow,
		onBoard,
		ringMiddle,
		type DialPress,
		type ShownVote
	} from './vote-clock.ts';
	import { Countdown } from './countdown.svelte.ts';
	import SaloonHand from './SaloonHand.svelte';
	import type { VoteBlock, VoteSeat } from './vote-tally.ts';
	import VoteDial from './VoteDial.svelte';
	import VoteOutcome from './VoteOutcome.svelte';

	/**
	 * A vote on a nomination, over a board's seats (Trevor's pick, 2026-12-17: B, on the board):
	 * an arrow from who nominated to who was nominated, a hand on every seat that has one up, solid
	 * once it is counted, the clock hand turned to the seat the count has reached, which glows, and
	 * in the middle a clock face (VoteDial) with the votes so far and this device's own `controls`.
	 * Once the votes are recorded it says what came of them. The same on players' phones, Public Town and the
	 * Storyteller's board. It lies over the board and moves nothing; only its controls take taps.
	 */
	interface Props {
		vote: ShownVote;
		seats: readonly VoteSeat[];
		/** Who is on the block today, for how many votes it takes to beat them. */
		block?: VoteBlock;
		/** Each seat's place, in the order of `seats`, in percent of the board. */
		points: readonly (SeatPoint | undefined)[];
		/** A token's width in px. */
		size: number;
		board: { width: number; height: number };
		/** Marks who nominated whom on their seats: not on a board that has those marks already. */
		pair?: boolean;
		controls?: Snippet;
		/** The Storyteller's: what a tap on the clock does, and Cancel on its edge. */
		press?: DialPress;
		onCancel?: () => void;
		/** The clock the Storyteller picked for the board, when it isn't the app's own. */
		clock?: ClockLook;
		/** Where the middle is on the board, in px, for what keeps clear of it. */
		box?: { x: number; y: number; w: number; h: number };
	}

	let {
		vote,
		seats,
		block,
		points,
		size,
		board,
		pair = false,
		controls,
		press,
		onCancel,
		clock,
		// eslint-disable-next-line no-useless-assignment -- bindable: the grim's reminders keep clear of it
		box = $bindable()
	}: Props = $props();

	const places = $derived(
		new Map(seats.flatMap((s, i) => (points[i] ? [[s.seatId, points[i]] as const] : [])))
	);
	const centre = $derived(ringMiddle(places.values()));
	const angles = $derived(
		new Map(
			[...places].map(([id, p]) => [
				id,
				(Math.atan2(
					((p.y - centre.y) / 100) * board.height,
					((p.x - centre.x) / 100) * board.width
				) *
					180) /
					Math.PI
			])
		)
	);
	/** The count is going round: nothing to point at when everyone is counted at once. */
	const counting = $derived(vote.counting === 'sequence' && vote.counted > 0 && !vote.outcome);
	/** A scene has no hand of its own to turn. */
	const hand = $derived(
		counting && !clock?.scene ? clockHand({ vote, places, board, size }) : undefined
	);
	const reachedAt = $derived(counting ? places.get(vote.order[vote.counted - 1]) : undefined);
	const arrow = $derived.by(() => {
		const from = vote.nominator && places.get(vote.nominator);
		const to = places.get(vote.nominee);
		if (!from || !to || from === to || !dial || vote.outcome) return undefined;
		const middle = onBoard(centre, board);
		return nominationArrow(onBoard(from, board), onBoard(to, board), { middle, dial, size });
	});
	const countdown = new Countdown(() => vote);
	const nameOf = (seatId: SeatId) =>
		seats.find((s) => s.seatId === seatId)?.name as PlayerName | undefined;
	const counted = $derived(new Set(vote.order.slice(0, vote.counted)));
	/** What a counted hand added when it wasn't one vote, in place of its icon: +3 (the Bureaucrat), -1 (the Thief). */
	const signed = (votes: number) => intl.number(votes, { signDisplay: 'exceptZero' });

	/** The clock face, and what is over and under it, in px. */
	let dial = $state(0);
	let over = $state({ w: 0, h: 0 });
	let under = $state({ w: 0, h: 0 });
	$effect(() => {
		box = {
			x: (centre.x / 100) * board.width,
			y: (centre.y / 100) * board.height + (under.h - over.h) / 2,
			w: Math.max(dial, over.w, under.w),
			h: dial + over.h + under.h
		};
	});
	$effect(() => () => (box = undefined));
</script>

<!-- One mark on a seat's rim: the clock's own picture, or else the app's icon. -->
{#snippet mark(picture: string | undefined, icon: IconSlot, on: boolean)}
	{#if picture}<span class="slot own" style:background-image="url({picture})"></span>
	{:else}<span class="slot" data-on={on || undefined}
			><Icon name={icon} weight={icon === 'vote' && on ? 'fill' : undefined} /></span
		>{/if}
{/snippet}

{#if clock?.behind && dial}
	<span
		class="behind"
		data-testid="vote-clock-behind"
		aria-hidden="true"
		style:left="{centre.x}%"
		style:top="{centre.y}%"
		style:width="{dial * BEHIND_SCALE}px"
		style:background-image="url({clock.behind})"
	></span>
{/if}
{#if arrow}
	<svg
		class="arrow"
		data-dim={vote.counted > 0 || undefined}
		viewBox="0 0 {board.width} {board.height}"
		aria-hidden="true"
		data-testid="nomination-arrow"
	>
		{#each [true, false] as edge (edge)}
			<g class:edge stroke-width={arrow.width + (edge ? 4 : 0)}
				><path d={arrow.line} /><polygon points={arrow.head} stroke-width={edge ? 4 : 0} /></g
			>
		{/each}
	</svg>
{/if}
{#if hand}
	<span
		class="clock-hand"
		class:pictured={!!clock?.hand}
		class:ticks={clock?.ticks}
		data-testid="vote-clock-hand"
		aria-hidden="true"
		style={clock?.hand && handStyle(clock.hand)}
		style:left="{centre.x}%"
		style:top="{centre.y}%"
		style:width="{hand.length}px"
		style:rotate="{hand.angle}deg"
		>{#if !clock?.hand}<SaloonHand length={hand.length} {size} />{/if}</span
	>
{/if}
{#if reachedAt}
	<span
		class="reached"
		data-testid="vote-reached"
		aria-hidden="true"
		style:left="{reachedAt.x}%"
		style:top="{reachedAt.y}%"
		style:width="{size}px"
	></span>
{/if}
{#each seats as seat, i (seat.seatId)}
	{@const point = points[i]}
	{@const up = vote.hands.includes(seat.seatId)}
	{@const done = counted.has(seat.seatId)}
	{@const role = !pair
		? undefined
		: seat.seatId === vote.nominee
			? 'nominated'
			: seat.seatId === vote.nominator
				? 'nominator'
				: undefined}
	{#if point && (up || role)}
		<span
			class="seat-marks"
			style:left="{point.x}%"
			style:top="{point.y}%"
			style:--size="{size}px"
			aria-hidden="true"
		>
			{#if role}<RimPill side="left" testid="vote-{role}"
					>{@render mark(clock?.marks?.[role], role, true)}</RimPill
				>{/if}
			{#if up}<RimPill side="right" testid="vote-hand"
					>{#if done && vote.worth?.[seat.seatId] !== undefined}<b class="slot worth" data-on
							>{signed(vote.worth[seat.seatId])}</b
						>{:else}{@render mark(
							clock?.marks?.[done ? 'counted' : 'raised'],
							'vote',
							done
						)}{/if}</RimPill
				>{/if}
		</span>
	{/if}
{/each}
<div
	class="middle"
	role="group"
	aria-label={t('nomination-vote.title')}
	data-testid="nomination-vote"
	style:left="{centre.x}%"
	style:top="{centre.y}%"
	style:--board="{Math.min(board.width, board.height)}px"
>
	<VoteDial
		{vote}
		{seats}
		{block}
		{angles}
		{controls}
		{press}
		{onCancel}
		{clock}
		countdown={countdown.left}
		bind:width={dial}
		bind:over
		bind:under
	/>
	{#if vote.outcome}<div class="outcome">
			<VoteOutcome outcome={vote.outcome} nominee={vote.nominee} {nameOf} />
		</div>{/if}
</div>

<style>
	/* On the board's floor, under its seats and reminders. */
	.behind {
		position: absolute;
		aspect-ratio: 1;
		translate: -50% -50%;
		background: center / contain no-repeat;
		pointer-events: none;
	}
	/* On the board's floor too: a seat it passes stays on top. */
	.arrow {
		position: absolute;
		inset: 0;
		inline-size: 100%;
		block-size: 100%;
		pointer-events: none;
		fill: none;
		stroke: var(--on-surface);
		stroke-linecap: round;
		stroke-linejoin: round;
		transition: opacity var(--duration-slow);
	}
	.arrow polygon {
		fill: var(--on-surface);
	}
	/* Its outline, so it shows on any background. */
	.arrow .edge {
		stroke: var(--surface);
	}
	/* While the count goes round, the hand leads. */
	.arrow[data-dim] {
		opacity: 0.55;
	}
	.outcome {
		position: absolute;
		z-index: var(--z-above);
		inset-block-start: 0;
		inset-inline-start: 50%;
		translate: -50% -65%;
	}
	/* Over the board's floor and under its seats' marks; it turns about the ring's middle. */
	.clock-hand {
		position: absolute;
		z-index: var(--z-above);
		translate: 0 -50%;
		transform-origin: 0 50%;
		pointer-events: none;
		transition: rotate var(--duration-slow) var(--ease-out);
	}
	.clock-hand.pictured {
		border: 0 solid transparent;
	}
	/* Snaps a little past each seat and back, as a clock's second hand does. */
	.clock-hand.ticks {
		transition-duration: var(--duration-fast);
		transition-timing-function: cubic-bezier(0.3, 1.9, 0.5, 1);
	}
	:global(:root[data-motion-off]) .clock-hand {
		transition: none;
	}
	/* A token's own box, so the marks sit on its rim as the seat's other marks do. */
	.seat-marks {
		position: absolute;
		z-index: var(--z-above-2);
		inline-size: var(--size);
		block-size: var(--size);
		translate: -50% -50%;
		pointer-events: none;
	}
	/* Under the seat, so its name and marks stay clear of the glow. */
	.reached {
		position: absolute;
		aspect-ratio: 1;
		translate: -50% -50%;
		border-radius: 50%;
		pointer-events: none;
		box-shadow:
			0 0 0 calc(0.2 * var(--u)) var(--heading),
			0 0 calc(1.2 * var(--u)) calc(0.4 * var(--u)) var(--heading);
	}
	.slot {
		display: grid;
		place-items: center;
		inline-size: var(--slot);
		block-size: var(--slot);
		border-radius: 50%;
		color: var(--on-surface);
		--icon-size: calc(var(--slot) * 0.75);
	}
	/* Counted, and the pair: the nomination marks' one neutral fill (SeatToken). */
	.slot[data-on] {
		background: var(--on-surface);
		color: var(--surface);
	}
	/* In the hand's own place, so the mark never grows past the board's edge. */
	.worth {
		font-size: calc(var(--slot) * 0.62);
		line-height: 1;
	}
	.slot.own {
		border-radius: 0;
		background: center / contain no-repeat;
	}
	.middle {
		position: absolute;
		z-index: var(--z-above-2);
		translate: -50% -50%;
	}
</style>
