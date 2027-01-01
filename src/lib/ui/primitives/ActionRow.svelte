<script lang="ts">
	import type { HTMLButtonAttributes } from 'svelte/elements';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';

	/**
	 * Something to do, as a row of a list: its icon, its name, how it stands now and the arrow,
	 * the whole row pressable. Rows in one list all look alike, whether they act at once or open
	 * a window (Trevor, 2027-01-01, picked "One list" for the pane's Session). `danger` fills the
	 * row red, as Menu's.
	 */
	interface Props extends Omit<HTMLButtonAttributes, 'children' | 'value'> {
		icon: IconSlot;
		label: string;
		/** How it stands now, such as On. */
		value?: string;
		danger?: boolean;
	}

	let { icon, label, value, danger = false, ...rest }: Props = $props();
</script>

<button type="button" class="action-row" data-danger={danger || undefined} {...rest}>
	<Icon name={icon} />
	<span class="name">{label}</span>
	{#if value}<span class="value">{value}</span>{/if}
	<span class="go"><Icon name="forward" /></span>
</button>

<style>
	.action-row {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		width: 100%;
		min-height: calc(var(--tap-target) + var(--space-1));
		padding: var(--space-1);
		border: 0;
		border-bottom: 1px solid var(--border);
		background: none;
		color: var(--on-surface);
		font: inherit;
		font-family: var(--font-control);
		font-weight: 600;
		text-align: start;
		cursor: pointer;
		touch-action: manipulation;
	}
	.name {
		flex: 1;
		min-width: 0;
	}
	.value {
		color: var(--on-surface-muted);
		font-weight: var(--text-weight);
	}
	.go {
		display: grid;
		color: var(--on-surface-muted);
	}
	.action-row[data-danger] {
		border-bottom-color: transparent;
		border-radius: var(--radius-md);
		background: var(--danger);
	}
	.action-row[data-danger] .go {
		color: inherit;
	}
	.action-row:focus-visible {
		outline: 0.2em solid var(--focus);
		outline-offset: -0.2em;
	}
	.action-row:disabled {
		opacity: 0.5;
		cursor: default;
	}
</style>
