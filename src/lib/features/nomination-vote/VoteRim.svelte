<script lang="ts">
	import type { SeatId } from '#lib/core/model/index.ts';
	import type { ClockRim } from '#lib/core/nomination-clock/clock-file.ts';
	import type { ShownVote } from './vote-clock.ts';
	import { bulbSize, rimMarks, segmentPath } from './vote-rim.ts';

	/**
	 * Round a vote's clock, a mark for every player where they sit, which lights as the count
	 * passes a raised hand: a line, a bulb or a segment of a ring (Trevor, 2026-12-27: "Allow both
	 * as options from the workshop"). `--marks` and `--counted` are its colours.
	 */
	interface Props {
		vote: ShownVote;
		/** Each seat's direction from the middle, in degrees clockwise from straight right. */
		angles: ReadonlyMap<SeatId, number>;
		style?: 'lines' | ClockRim;
	}

	let { vote, angles, style = 'lines' }: Props = $props();

	const marks = $derived(rimMarks(vote, angles));
	const bulb = $derived(bulbSize(marks.length));
	const uid = $props.id();
</script>

<svg
	class="rim"
	viewBox="-50 -50 100 100"
	aria-hidden="true"
	data-rim={style}
	data-testid="vote-rim"
>
	{#if style === 'bulbs'}<defs
			><radialGradient id="{uid}-light"
				><stop class="near" offset="0.25" /><stop class="far" offset="1" /></radialGradient
			></defs
		>{/if}
	{#each marks as mark (mark.seatId)}
		{#if style === 'segments'}<path d={segmentPath(mark)} data-state={mark.state} />
		{:else if style === 'bulbs'}<g
				transform="rotate({mark.angle}) translate(40.8)"
				data-state={mark.state}
				>{#if mark.state === 'counted'}<circle
						r={bulb * 2.3}
						fill="url(#{uid}-light)"
					/>{/if}<circle class="bulb" r={bulb} />{#if mark.state === 'counted'}<circle
						class="wire"
						r={bulb * 0.45}
					/>{/if}</g
			>
		{:else}<line x1="39" x2="45" transform="rotate({mark.angle})" data-state={mark.state} />{/if}
	{/each}
</svg>

<style>
	.rim {
		--off: var(--marks, currentcolor);
		--lit: var(--counted, var(--heading));
		position: absolute;
		inset: 0;
		overflow: visible;
	}
	line {
		stroke: var(--off);
		stroke-width: 3;
		stroke-linecap: round;
		opacity: 0.25;
	}
	line[data-state='raised'] {
		opacity: 0.6;
	}
	line[data-state='counted'] {
		stroke: var(--lit);
		stroke-width: 6;
		opacity: 1;
	}
	.bulb {
		fill: var(--off);
		fill-opacity: 0.2;
		stroke: var(--off);
		stroke-opacity: 0.5;
		stroke-width: 0.7;
	}
	[data-state='raised'] .bulb {
		stroke: var(--lit);
		stroke-opacity: 1;
		stroke-width: 1.3;
	}
	[data-state='passed'] .bulb {
		fill-opacity: 0;
		stroke-opacity: 0.3;
	}
	[data-state='counted'] .bulb {
		fill: var(--lit);
		fill-opacity: 1;
		stroke: none;
	}
	.wire {
		fill: var(--frame-shine);
	}
	.near {
		stop-color: var(--lit);
		stop-opacity: 0.75;
	}
	.far {
		stop-color: var(--lit);
		stop-opacity: 0;
	}
	path {
		fill: none;
		stroke: var(--off);
		stroke-opacity: 0.22;
		stroke-width: 9;
	}
	path[data-state='passed'] {
		stroke-opacity: 0.08;
	}
	path[data-state='raised'] {
		stroke: var(--lit);
		stroke-opacity: 0.45;
	}
	path[data-state='counted'] {
		stroke: var(--lit);
		stroke-opacity: 1;
		filter: drop-shadow(0 0 0.1rem var(--lit));
	}
</style>
