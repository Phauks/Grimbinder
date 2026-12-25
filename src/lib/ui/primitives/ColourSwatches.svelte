<script lang="ts">
	import ChoiceGroup from './ChoiceGroup.svelte';

	interface Swatch {
		value: string;
		label: string;
		/** What the swatch is filled with. */
		colour: string;
	}

	/**
	 * Preset colour swatches and, after them, any colour from the browser's own picker (Trevor,
	 * 2026-11-10: "at least option for full custom"): a generic token's symbol colour and a
	 * ready-made profile picture's disc.
	 */
	interface Props {
		label: string;
		/** Hide the label visually (it stays the accessible name). */
		hideLabel?: boolean;
		customLabel: string;
		options: Swatch[];
		/** A preset's value, a picked `#rrggbb`, or undefined for none. */
		value: string | undefined;
		/** A preset's value or a picked colour; undefined when `clearable` cleared it. */
		onChange: (value: string | undefined) => void;
		/** A tap on the chosen colour clears it. */
		clearable?: boolean;
		/** Shown but not choosable (no reflow while it has no effect). */
		disabled?: boolean;
		/**
		 * Rows of `--swatch-columns` cells (the host sets it), the label hidden; else one line.
		 */
		grid?: boolean;
	}

	let {
		label,
		hideLabel = false,
		customLabel,
		options,
		value,
		onChange,
		clearable = false,
		disabled = false,
		grid = false
	}: Props = $props();

	const preset = $derived(options.some((o) => o.value === value));
	const custom = $derived(value !== undefined && !preset ? value : undefined);

	/** The picked colour: a tap while it is chosen clears it, as a preset's does. */
	function customTap(event: MouseEvent) {
		if (!clearable || custom === undefined) return;
		event.preventDefault();
		onChange(undefined);
	}
</script>

<div class="colours" data-grid={grid || undefined}>
	<ChoiceGroup
		{label}
		hideLabel={hideLabel || grid}
		layout="row"
		{clearable}
		value={preset ? (value as string) : ''}
		{options}
		onChange={(v) => onChange(v || undefined)}
		{disabled}
	>
		{#snippet item(option)}<span
				class="swatch"
				style:background={options.find((o) => o.value === option.value)?.colour}
				><span class="visually-hidden">{option.label}</span></span
			>{/snippet}
	</ChoiceGroup>
	<label
		class="custom"
		data-chosen={custom !== undefined || undefined}
		data-disabled={disabled || undefined}
		title={customLabel}
	>
		<span class="visually-hidden">{customLabel}</span>
		<span class="swatch wheel" style:background={custom}></span>
		<input
			type="color"
			value={custom}
			{disabled}
			onclick={customTap}
			oninput={(event) => onChange(event.currentTarget.value.toLowerCase())}
			data-testid="custom-colour"
		/>
	</label>
</div>

<style>
	.colours {
		display: flex;
		align-items: end;
		gap: var(--space-2);
	}
	.colours :global(.options) {
		flex-wrap: nowrap;
	}
	/* The swatches and the custom cell share one grid. */
	.colours[data-grid] {
		display: grid;
		grid-template-columns: repeat(var(--swatch-columns, 6), minmax(0, 1fr));
		gap: var(--space-1);
	}
	.colours[data-grid] :global([data-scope='radio-group'][data-part='root']),
	.colours[data-grid] :global([data-scope='radio-group'] .options) {
		display: contents;
	}
	.colours[data-grid] :global([data-scope='radio-group'][data-part='item']) {
		justify-content: center;
		min-width: 0;
		padding-inline: 0;
	}
	.colours[data-grid] :global([data-scope='radio-group'][data-part='item-text']) {
		display: grid;
		place-items: center;
	}
	.swatch {
		display: inline-block;
		width: 1.4em;
		height: 1.4em;
		border: 0.0625rem solid var(--border);
		border-radius: 50%;
		vertical-align: middle;
	}
	/* Every hue until one is picked, then the picked colour. */
	.wheel {
		background: var(--colour-wheel);
	}
	.custom {
		position: relative;
		display: grid;
		place-items: center;
		min-width: var(--tap-target);
		min-height: var(--tap-target);
		border: var(--card-border);
		border-radius: var(--card-radius);
		background: var(--choice-background);
		cursor: pointer;
	}
	.colours[data-grid] .custom {
		min-width: 0;
	}
	.custom[data-chosen] {
		border-color: var(--choice-selected-border);
		background: var(--choice-selected-background);
		box-shadow: inset 0 0 0 1px var(--choice-selected-border);
	}
	.custom[data-disabled] {
		opacity: 0.5;
		cursor: default;
	}
	.custom:focus-within {
		outline: 3px solid var(--focus);
		outline-offset: 2px;
	}
	/* The browser's picker opens from the whole cell; its own swatch isn't drawn. */
	.custom input {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		opacity: 0;
		cursor: inherit;
	}
</style>
