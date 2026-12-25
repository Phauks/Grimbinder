<script lang="ts">
	import DaySun from './DaySun.svelte';

	/** The clock on the horizon, under the sun's path, at the top of the timer's controls. */
	interface Props {
		clock: string;
		/** The share of the day's time still to come, 1 to 0; at night there is no sun. */
		left?: number;
		/** Time's up. */
		done: boolean;
	}

	let { clock, left, done }: Props = $props();
</script>

<div class="face" data-done={done ? '' : undefined}>
	{#if left !== undefined}<DaySun wide tall {left} />{/if}
	<span class="clock" role="timer" aria-live={done ? 'assertive' : 'off'}>{clock}</span>
</div>

<style>
	.face {
		position: relative;
		display: grid;
		justify-items: center;
		aspect-ratio: 270 / 72;
	}
	.clock {
		position: absolute;
		bottom: 17%;
		font-size: 2.7rem;
		font-variant-numeric: tabular-nums;
		font-weight: 700;
		line-height: 1;
		/* Reads over the sky the sun has crossed. */
		text-shadow: 0 0 0.3em var(--dialog-background, var(--surface));
	}
	/* Time's up shows in red, held still: no flashing (Trevor, 2026-11-15: "annoying"). */
	.face[data-done] .clock {
		color: var(--evil-text);
	}
</style>
