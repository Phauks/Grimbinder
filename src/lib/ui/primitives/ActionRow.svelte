<script lang="ts">
	import Icon from '#lib/ui/icons/Icon.svelte';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';

	/**
	 * Something to do, as a row of a list: its icon, its name, how it stands now and the arrow,
	 * the whole row pressable. Rows in one list all look alike, whether they act at once or open
	 * a window (Trevor, 2027-01-01, picked "One list" for the pane's Session). `danger` fills the
	 * row red, as Menu's. An ActionList holds them under a heading.
	 */
	interface Props {
		icon: IconSlot;
		label: string;
		/** How it stands now, such as On. */
		value?: string;
		danger?: boolean;
		disabled?: boolean;
		/** The row is a link to a page of the app. */
		href?: string;
		onclick?: () => void;
		'data-testid'?: string;
	}

	let {
		icon,
		label,
		value,
		danger = false,
		disabled = false,
		href,
		onclick,
		'data-testid': testid
	}: Props = $props();
</script>

{#snippet inside()}
	<Icon name={icon} />
	<span class="name">{label}</span>
	{#if value}<span class="value">{value}</span>{/if}
	<span class="go"><Icon name="forward" /></span>
{/snippet}

{#if href}
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the caller resolves href -->
	<a class="action-row" {href} data-testid={testid}>{@render inside()}</a>
{:else}
	<button
		type="button"
		class="action-row"
		data-danger={danger || undefined}
		data-testid={testid}
		{disabled}
		{onclick}>{@render inside()}</button
	>
{/if}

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
		text-decoration: none;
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
	/* Filled, so clear of the line under the row above. */
	:global(.action-row) + .action-row[data-danger] {
		margin-block-start: var(--space-2);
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
