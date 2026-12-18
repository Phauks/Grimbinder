<script lang="ts">
	import { MAX_CLOCK_SECONDS } from '#lib/core/one-night/day-clock.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';

	/**
	 * The day clock's length, any the host likes (Trevor, 2026-12-18: "Clock for these games
	 * should be any amount of time deemed okay"): minutes typed, seconds chosen. 0:00 is no clock.
	 */
	interface Props {
		seconds: number;
		/** The section's title, when the clock is not the day's (a word game's round). */
		title?: string;
	}

	let { seconds = $bindable(), title }: Props = $props();
	const minutes = $derived(Math.floor(seconds / 60));
	const rest = $derived(seconds % 60);
	const SECONDS = Array.from({ length: 60 }, (_, i) => i);

	function set(m: number, s: number) {
		seconds = Math.min(MAX_CLOCK_SECONDS, m * 60 + s);
	}
</script>

<PageSection title={title ?? t('one-night.dayClock')}>
	<div class="clock">
		<TextField
			label={t('one-night.minutes')}
			value={String(minutes)}
			inputmode="numeric"
			maxlength={2}
			filter={(v) => v.replace(/\D/g, '')}
			oninput={(v) => set(Number(v || 0), rest)}
			testid="clock-minutes"
		/>
		<NumberSelect
			label={t('one-night.seconds')}
			value={rest}
			max={59}
			values={SECONDS}
			format={(n) => String(n).padStart(2, '0')}
			onchange={(v) => set(minutes, v)}
		/>
	</div>
</PageSection>

<style>
	.clock {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--space-3);
		max-width: 24em;
	}
</style>
