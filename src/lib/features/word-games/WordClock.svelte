<script lang="ts">
	import { clockLeft, type SpyfallClock } from '#lib/core/word-games/spyfall.ts';
	import { formatClock } from './clock-text.ts';

	/**
	 * A word game's round clock, counting down while it runs. It reads the time left from the
	 * game itself (left, and since when it has run), so a reload shows the same time; when it
	 * reaches nothing it says so once.
	 */
	interface Props {
		clock: SpyfallClock;
		ontimeup: () => void;
		testid?: string;
	}

	let { clock, ontimeup, testid }: Props = $props();
	let now = $state(Date.now());
	const left = $derived(clockLeft(clock, now));

	$effect(() => {
		if (clock.since === undefined) return;
		const tick = setInterval(() => (now = Date.now()), 250);
		return () => clearInterval(tick);
	});

	$effect(() => {
		if (clock.since !== undefined && left <= 0) ontimeup();
	});
</script>

<p class="clock" class:running={clock.since !== undefined} data-testid={testid}>
	{formatClock(left)}
</p>

<style>
	.clock {
		margin: 0;
		font-size: 3rem;
		font-variant-numeric: tabular-nums;
		text-align: center;
		color: var(--on-surface-muted);
	}
	.running {
		color: var(--accent);
	}
</style>
