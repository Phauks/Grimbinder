<script lang="ts">
	import { MAX_CLOCK_SECONDS } from '#lib/core/one-night/day-clock.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';

	/** A clock's length, any at all: minutes typed, seconds chosen. */
	interface Props {
		seconds: number;
		onChange: (seconds: number) => void;
		disabled?: boolean;
	}
	let { seconds, onChange, disabled = false }: Props = $props();

	const minutes = $derived(Math.floor(seconds / 60));
	const rest = $derived(seconds % 60);
	const SECONDS = Array.from({ length: 60 }, (_, i) => i);

	const set = (m: number, s: number) => onChange(Math.min(MAX_CLOCK_SECONDS, m * 60 + s));
</script>

<div class="clock">
	<TextField
		label={t('one-night.minutes')}
		value={String(minutes)}
		inputmode="numeric"
		maxlength={2}
		filter={(v) => v.replace(/\D/g, '')}
		oninput={(v) => set(Number(v || 0), rest)}
		{disabled}
		testid="clock-minutes"
	/>
	<NumberSelect
		label={t('one-night.seconds')}
		value={rest}
		max={59}
		values={SECONDS}
		format={(n) => String(n).padStart(2, '0')}
		onchange={(v) => set(minutes, v)}
		{disabled}
	/>
</div>

<style>
	.clock {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--space-3);
		max-width: 24em;
	}
</style>
