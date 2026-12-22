<script lang="ts">
	/**
	 * A slider and its value beside it, as a setting shows it (SettingSlider) and a list of
	 * them does, one a row (the call's Volume).
	 */
	interface Props {
		/** The slider's name, read out; or the id of a visible one. */
		label?: string;
		labelledBy?: string;
		value: number;
		min: number;
		max: number;
		step: number;
		/** How the value reads beside the slider; a whole percentage by default. */
		format?: (value: number) => string;
		disabled?: boolean;
		/** Called as the slider moves (at most once a frame), so the change shows while dragging. */
		onChange: (value: number) => void;
	}

	let {
		label,
		labelledBy,
		value,
		min,
		max,
		step,
		format = (v) => `${Math.round(v * 100)}%`,
		disabled = false,
		onChange
	}: Props = $props();

	// Applies the size live while dragging (Trevor: show the change as it happens), at most
	// once per animation frame so a fast drag doesn't restyle the page more than it can paint.
	let next: number | null = null;
	let frame = 0;

	function move(raw: number) {
		next = raw;
		if (frame) return;
		frame = requestAnimationFrame(() => {
			frame = 0;
			if (next !== null && next !== value) onChange(next);
			next = null;
		});
	}
</script>

<div class="slider">
	<input
		type="range"
		aria-label={label}
		aria-labelledby={labelledBy}
		aria-valuetext={format(value)}
		{min}
		{max}
		{step}
		{value}
		{disabled}
		oninput={(event) => move(Number(event.currentTarget.value))}
	/>
	<!-- Fixed width, so the number changing never moves the slider. -->
	<output aria-hidden="true">{format(value)}</output>
</div>

<style>
	.slider {
		display: flex;
		flex: 1;
		width: 100%;
		align-items: center;
		gap: var(--space-2) var(--space-3);
	}
	input {
		flex: 1 1 calc(12 * var(--u));
		min-width: 0;
		min-height: var(--tap-target);
		margin: 0;
		accent-color: var(--accent);
		cursor: pointer;
	}
	input:disabled {
		opacity: 0.4;
		cursor: default;
	}
	input:focus-visible {
		outline: 2px solid var(--focus);
		outline-offset: 2px;
	}
	output {
		flex: none;
		min-width: 5ch;
		text-align: end;
		font-variant-numeric: tabular-nums;
	}
</style>
