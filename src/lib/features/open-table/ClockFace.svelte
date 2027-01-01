<script lang="ts">
	import { isOver, isRunning, shown } from '#lib/core/rules/day/day-timer.ts';
	import type { TableClock } from '#lib/core/open-table/live-parts.ts';
	import { intl } from '#lib/i18n/locale.svelte.ts';
	import Readout from './Readout.svelte';

	/**
	 * A clock of the open table: the time of day where this device is, or a stopwatch or a
	 * countdown, which every device works out from when it was started.
	 */
	let { clock, words }: { clock: TableClock; words: string | undefined } = $props();

	let now = $state(Date.now());
	$effect(() => {
		now = Date.now();
		if (clock.mode !== 'time' && !isRunning(clock)) return;
		const tick = setInterval(() => (now = Date.now()), 250);
		return () => clearInterval(tick);
	});
	const reads = $derived(
		clock.mode === 'time'
			? intl.date(now, { hour: 'numeric', minute: '2-digit' })
			: shown(clock, now, clock.mode)
	);
	const over = $derived(clock.mode === 'down' && clock.durationMs > 0 && isOver(clock, now));
</script>

<Readout {reads} {words} {over} />
