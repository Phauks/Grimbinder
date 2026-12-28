<script lang="ts">
	import type { Snippet } from 'svelte';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';

	/**
	 * One item in a list of rows (a list item, so put it in a `ul`): its kind's icon, its name
	 * over a muted line of facts, a short state at the end and any buttons after it. The name
	 * and line are a link (`href`) or a button (`onclick`) to the item. A game's Needs on a
	 * Workshop item and in a room use it.
	 */
	interface Props {
		/** Or a snippet, for a picture as large as an icon. */
		icon: IconSlot | Snippet;
		name: string;
		/** The muted line under the name, cut short with an ellipsis. */
		line: string;
		/** A link to another site (`https://`) opens in a new tab. */
		href?: string;
		onclick?: () => void;
		/** The muted line takes the lines it needs, where it is what the list is for. */
		wrap?: boolean;
		/**
		 * Given (true or false) in a list whose chosen item shows beside it: every row keeps room
		 * for the mark, and the chosen one is marked.
		 */
		current?: boolean;
		/** A dashed line under the row, for an item that is only offered here. */
		dashed?: boolean;
		/** The state at the end, muted unless `have`. */
		state?: Snippet;
		have?: boolean;
		/** Buttons after the state. */
		end?: Snippet;
		/** Under the row, from its name to its end: what someone wrote about the item. */
		below?: Snippet;
	}

	let {
		icon,
		name,
		line,
		href,
		onclick,
		wrap = false,
		current,
		dashed = false,
		state,
		have = false,
		end,
		below
	}: Props = $props();
	const away = $derived(!!href?.startsWith('https://'));
</script>

{#snippet what()}
	<span class="name">{name}</span>
	<span class="muted" class:wrap>{line}</span>
{/snippet}

<li
	class="row"
	class:choosable={current !== undefined}
	class:current
	class:dashed
	class:ended={!!end}
>
	<span class="icon"
		>{#if typeof icon === 'string'}<Icon name={icon} />{:else}{@render icon()}{/if}</span
	>
	{#if href}
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the caller resolves href -->
		<a class="what" {href} target={away ? '_blank' : undefined} rel={away ? 'noopener' : undefined}
			>{@render what()}</a
		>
	{:else if onclick}
		<button type="button" class="what" aria-current={current || undefined} {onclick}
			>{@render what()}</button
		>
	{:else}
		<span class="what">{@render what()}</span>
	{/if}
	<span class="state" class:have>{@render state?.()}</span>
	{#if end}<span class="end">{@render end()}</span>{/if}
	{#if below}<div class="below">{@render below()}</div>{/if}
</li>

<style>
	.row {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-3);
		min-height: var(--tap-target);
		padding-block: var(--space-2);
		border-bottom: var(--card-border);
	}
	/* Marked without moving anything: the ring and the fill sit inside the row. */
	.row.choosable {
		padding-inline: var(--space-2);
	}
	.row.current {
		border-radius: var(--radius-md);
		background: var(--card-background);
		box-shadow: inset 0 0 0 0.15em var(--accent);
	}
	.row.ended {
		grid-template-columns: auto minmax(0, 1fr) auto auto;
	}
	.end {
		display: flex;
	}
	.below {
		grid-column: 2 / -1;
	}
	.row.dashed {
		border-bottom-style: dashed;
	}
	.icon {
		font-size: 1.4em;
		color: var(--heading);
	}
	.what {
		display: flex;
		flex-direction: column;
		min-width: 0;
		line-height: calc(1.3 * var(--line-spacing));
	}
	a.what {
		color: inherit;
		text-decoration: none;
	}
	button.what {
		all: unset;
		cursor: pointer;
		display: flex;
		flex-direction: column;
		min-width: 0;
		line-height: calc(1.3 * var(--line-spacing));
	}
	/* A link or button takes the row's full height, a thumb's worth of target. */
	a.what,
	button.what {
		align-self: stretch;
		justify-content: center;
		margin-block: calc(
			-1 * var(--space-2)
		); /* overlap-ok: gives back the row's own padding, so it covers no neighbour */
		padding-block: var(--space-2);
	}
	button.what:focus-visible {
		outline: 0.2em solid var(--focus);
		outline-offset: 0.15em;
	}
	.name {
		color: var(--heading);
		letter-spacing: 0.04em;
	}
	.muted {
		color: var(--on-surface-muted);
		font-size: 0.9em;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.muted.wrap {
		white-space: normal;
	}
	.state {
		display: inline-flex;
		align-items: center;
		gap: 0.3em;
		color: var(--on-surface-muted);
		font-size: 0.9em;
		white-space: nowrap;
	}
	.state.have {
		color: var(--on-surface);
	}
</style>
