<script lang="ts">
	import { untrack } from 'svelte';
	import type { SeatId } from '#lib/core/model/index.ts';
	import { COUNTDOWN_MS, countedHands } from '#lib/core/sync/room-nomination-vote.ts';
	import { STEP_MS, type ShownVote } from '#lib/features/nomination-vote/vote-clock.ts';
	import VoteOnBoard from '#lib/features/nomination-vote/VoteOnBoard.svelte';
	import { claimSpeaker, playClip, unlockSound } from '#lib/features/sound/sound.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PreviewCorner from '#lib/ui/layout/PreviewCorner.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import SeatDisc from '#lib/ui/seating/SeatDisc.svelte';
	import { DEFAULT_SEAT_LAYOUT, seatPoints } from '#lib/ui/seating/seat-layout.ts';
	import type { ClockLook } from './clock-look.ts';

	/**
	 * A nomination clock at work: the board's own vote over a small ring of seats, on the
	 * clock's Workshop and Library pages and beside its maker. A tap on the clock counts the next
	 * player; Play runs a whole vote by itself (Trevor, 2026-12-28): the 3, 2, 1, the hand going
	 * round, and what came of it. Both play the clock's sounds here.
	 */
	interface Props {
		clock: ClockLook;
		/** How many players the count has passed. */
		counted?: number;
		/** Only a picture of the vote as it is, with nothing to press. */
		still?: boolean;
	}

	let { clock, counted = $bindable(5), still = false }: Props = $props();

	const COUNT = 8;
	const NEEDED = 4;
	const ids = Array.from({ length: COUNT }, (_, i) => `preview-${i}` as SeatId);
	const seats = ids.map((seatId, i) => ({ seatId, name: String(i + 1) }));
	/** The count goes round from the seat after the nominated player's, who is last. */
	const order = [...ids.slice(-1), ...ids.slice(0, -1)];
	const hands = [ids[7], ids[1], ids[2], ids[4]];

	let width = $state(0);
	let height = $state(0);
	const size = $derived(Math.min(width, height) * 0.145);
	/** Drawn in a little from the board's edge, so no seat is cut off. */
	const points = $derived(
		seatPoints(ids, DEFAULT_SEAT_LAYOUT, { width: width || 1, height: height || 1 }).map((p) => ({
			x: 50 + (p.x - 50) * 0.88,
			y: 50 + (p.y - 50) * 0.92
		}))
	);
	/** How long a played vote's result stays before the preview is as it was. */
	const RESULT_MS = 4000;

	/** A whole vote running by itself: where its count is, and whether its result shows. */
	let played = $state.raw<{ id: string; step: number; over: boolean }>();
	let plays = 0;
	let timer: ReturnType<typeof setTimeout> | undefined;
	let clip: AudioBufferSourceNode | undefined;
	let heard = 0;

	const base = {
		nominator: ids[1],
		nominee: ids[6],
		order,
		hands,
		needed: NEEDED,
		counting: 'sequence'
	} as const;
	const vote = $derived<ShownVote>({
		...base,
		counted: played ? played.step : counted,
		...(played ? { voteId: played.id, startsIn: COUNTDOWN_MS } : {}),
		...(played?.over ? { outcome: { result: 'on-the-block' } } : {})
	});

	/** The clock's sound for the count getting from one player to another. */
	function sound(from: number, to: number) {
		const had = countedHands({ ...base, counted: from }).length;
		const now = countedHands({ ...base, counted: to }).length;
		const audio = clock.sounds?.[now === NEEDED && clock.sounds.enough ? 'enough' : 'vote'];
		if (now <= had || !audio) return;
		quiet();
		const mine = heard;
		void playClip(audio).then((playing) => {
			if (mine === heard) clip = playing;
			else playing?.stop();
		});
	}

	function quiet() {
		heard++;
		clip?.stop();
		clip = undefined;
	}

	/** Ends a played vote; its last sound may ring out. */
	function end() {
		clearTimeout(timer);
		played = undefined;
	}

	function stop() {
		end();
		quiet();
	}
	$effect(() => () => stop());
	// A count set from outside (the maker showing a stage) ends a played vote.
	$effect(() => {
		void counted;
		untrack(end);
	});

	function step(id: string, at: number) {
		played = { id, step: at, over: false };
		sound(at - 1, at);
		timer = setTimeout(() => {
			if (at < COUNT) return step(id, at + 1);
			played = { id, step: at, over: true };
			timer = setTimeout(end, RESULT_MS);
		}, STEP_MS);
	}

	function play() {
		stop();
		// In the tap, so the sounds that follow are allowed.
		claimSpeaker();
		unlockSound();
		const id = `preview-${++plays}`;
		played = { id, step: 0, over: false };
		timer = setTimeout(() => step(id, 1), COUNTDOWN_MS);
	}

	function next() {
		end();
		claimSpeaker();
		const from = counted;
		counted = (counted + 1) % (COUNT + 1);
		sound(from, counted);
	}
</script>

<div class="room">
	<div
		class="table"
		class:bare={still}
		bind:clientWidth={width}
		bind:clientHeight={height}
		data-testid="clock-preview"
	>
		{#each seats as seat, i (seat.seatId)}
			<span class="seat" style:left="{points[i].x}%" style:top="{points[i].y}%"
				><SeatDisc {size} name="" number={i + 1} growIn={false} /></span
			>
		{/each}
		{#if width}<VoteOnBoard
				{vote}
				{seats}
				{points}
				{size}
				board={{ width, height }}
				{clock}
				pair
				press={still
					? undefined
					: {
							icon: 'timerStart',
							label: t('nomination-clock.next'),
							act: next,
							disabled: !!played && !played.over
						}}
			/>{/if}
		{#if !still}
			<PreviewCorner>
				<IconButton
					outlined
					icon={played ? 'soundStop' : 'timerStart'}
					label={t(played ? 'common.stop' : 'nomination-clock.play')}
					onclick={played ? stop : play}
				/>
			</PreviewCorner>
		{/if}
	</div>
</div>

<style>
	.room {
		container-type: inline-size;
		inline-size: 100%;
	}
	.table {
		position: relative;
		inline-size: 100%;
		max-inline-size: 30rem;
		margin-inline: auto;
		aspect-ratio: 1.15;
		border-radius: var(--radius-lg);
		background: var(--surface-texture);
		overflow: hidden;
	}
	/* A close-up of it has its own ground, and cuts it off itself. */
	.bare {
		border-radius: 0;
		background: none;
		overflow: visible;
	}
	/* Beside the maker's settings on a tablet: taller, so there is hand to see between clock and seat. */
	@container (max-width: 19rem) {
		.table {
			aspect-ratio: 0.72;
		}
	}
	.seat {
		position: absolute;
		translate: -50% -50%;
	}
</style>
