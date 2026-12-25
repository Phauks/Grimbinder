<script lang="ts">
	/**
	 * A labelled date: the phone's or browser's own date picker (`<input type="date">`), styled
	 * like TextField. Value is `YYYY-MM-DD`, or '' for none.
	 */
	interface Props {
		label: string;
		value?: string;
		/** Earliest date that may be picked, `YYYY-MM-DD`. */
		min?: string;
		/** Latest date that may be picked, `YYYY-MM-DD`. */
		max?: string;
		disabled?: boolean;
		hideLabel?: boolean;
		onChange?: (value: string) => void;
		testid?: string;
	}

	let {
		label,
		value = '',
		min,
		max,
		disabled = false,
		hideLabel = false,
		onChange,
		testid
	}: Props = $props();
</script>

<label class="date-field">
	<span class="label" class:visually-hidden={hideLabel}>{label}</span>
	<input
		type="date"
		{value}
		{min}
		{max}
		{disabled}
		data-testid={testid}
		onchange={(e) => onChange?.(e.currentTarget.value)}
	/>
</label>

<style>
	.date-field {
		display: grid;
		gap: var(--space-1);
		min-width: 0;
		font-family: var(--font-control);
	}
	.label {
		color: var(--on-surface-muted);
	}
	input {
		box-sizing: border-box;
		width: 100%;
		min-width: 0;
		min-height: var(--tap-target);
		padding: var(--space-2) var(--space-3);
		border: var(--card-border);
		border-radius: var(--radius-sm);
		background: var(--surface-raised);
		color: var(--on-surface);
		color-scheme: dark;
		font: var(--font-control);
		font-size: max(1rem, 16px); /* px-ok: iOS zooms into fields under 16px */
	}
	:disabled {
		opacity: 0.5;
	}
</style>
