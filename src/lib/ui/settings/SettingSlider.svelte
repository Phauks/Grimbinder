<script lang="ts">
	import SliderInput from '#lib/ui/primitives/SliderInput.svelte';
	import SettingRow from './SettingRow.svelte';

	interface Props {
		label: string;
		description?: string;
		/** The saved value, e.g. 1.25 for 125%. */
		value: number;
		min: number;
		max: number;
		step: number;
		/** The default; gives the label a reset icon (Trevor, 2026-10-16: an icon, not a button). */
		defaultValue?: number;
		/** How the value reads beside the slider; a whole percentage by default. */
		format?: (value: number) => string;
		/** Shown but unusable, e.g. a strength while its effect is off (no reflow). */
		disabled?: boolean;
		/** Called as the slider moves (at most once a frame), so the change shows while dragging. */
		onChange: (value: number) => void;
	}

	let {
		label,
		description,
		value,
		min,
		max,
		step,
		defaultValue,
		format,
		disabled = false,
		onChange
	}: Props = $props();
</script>

<!-- A setting with a continuous size (Trevor, 2026-10-16: granular sliders, not S/M/L), right
     of its name on every screen (Trevor, 2026-10-18). -->
<SettingRow
	layout="inline"
	{label}
	{description}
	onReset={defaultValue === undefined ? undefined : () => onChange(defaultValue)}
	isDefault={disabled || (defaultValue !== undefined && Math.abs(value - defaultValue) < step / 2)}
>
	{#snippet control(labelId)}
		<SliderInput labelledBy={labelId} {value} {min} {max} {step} {format} {disabled} {onChange} />
	{/snippet}
</SettingRow>
