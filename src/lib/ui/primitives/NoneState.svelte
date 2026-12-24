<script lang="ts">
	/**
	 * The one look for "nothing here": a list, section or screen with nothing in it, and a field
	 * with no value. A list or section says what it has none of, with that thing's icon, on a row
	 * inset to where a row's text starts. `fill` is for a whole screen or a screen's main list:
	 * the icon big and faint in the middle of its room, over the words (Trevor, 2026-12-23,
	 * picked "A: Big icon in the middle"). `inline` is the italic word alone, inside a value or a
	 * line (Trevor, 2026-11-18). `grim/none-state` reports a "None" drawn any other way.
	 */
	import type { HTMLAttributes } from 'svelte/elements';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';

	interface Base extends Omit<HTMLAttributes<HTMLElement>, 'class' | 'children'> {
		/** The element: `li` inside a list, `td` inside a table row, `span` inline. */
		as?: 'p' | 'li' | 'div' | 'span' | 'td';
		/** What there is none of, as its screen or section shows it. */
		icon?: IconSlot;
		/** A whole screen's, or its main list's: takes the room there is, the icon in the middle. */
		fill?: boolean;
		testid?: string;
		/** As `as="td"`: the columns it spans. */
		colspan?: number;
	}
	type Props = Base &
		(
			| {
					/** The word alone, no row height or inset: inside a value, a cell or a line of text. */
					inline: true;
					text?: string;
			  }
			| {
					inline?: false;
					/** What there is none of, in words ("No votes"), from `i18n/messages/en/none.ts`. */
					text: string;
			  }
		);

	let { as, inline = false, icon, text, fill = false, testid, ...rest }: Props = $props();
	const tag = $derived(as ?? (inline ? 'span' : 'p'));
</script>

<svelte:element
	this={tag}
	{...rest}
	class="none-state"
	data-inline={inline ? '' : undefined}
	data-icon={icon ? '' : undefined}
	data-fill={fill ? '' : undefined}
	data-testid={testid}
	>{#if icon}<span class="icon"><Icon name={icon} /></span>{/if}{text ??
		t('common.none')}</svelte:element
>

<style>
	.none-state {
		display: flex;
		align-items: center;
		min-height: var(--tap-target);
		margin: 0;
		padding-block: 0;
		/* Where a row's text starts; a list whose rows start elsewhere sets --none-inset. */
		padding-inline: var(--none-inset, var(--space-3));
		color: var(--on-surface-muted);
		font-style: italic;
		font-weight: var(--text-weight);
		text-align: start;
		list-style: none;
	}
	/* Words that say what is missing stand upright; only the bare "None" is italic. */
	.none-state[data-icon] {
		gap: var(--space-2);
		font-style: normal;
	}
	.icon {
		display: inline-grid;
		flex: none;
		--icon-size: 1.3em;
		opacity: 0.6;
	}
	.none-state[data-fill] {
		flex: 1;
		flex-direction: column;
		justify-content: center;
		box-sizing: border-box;
		min-height: max(100%, 12rem);
		padding-block: var(--space-3);
		font-size: 1.1rem;
		text-align: center;
	}
	[data-fill] .icon {
		--icon-size: 4.5rem;
		opacity: 0.45;
	}
	td.none-state {
		display: table-cell;
		/* A row tall and centred, also where a table lays its cells out as a grid. */
		height: var(--tap-target);
		align-content: center;
		vertical-align: middle;
	}
	td .icon {
		margin-inline-end: var(--space-2);
		vertical-align: middle;
	}
	.none-state[data-inline] {
		display: inline;
		min-height: 0;
		padding: 0;
	}
</style>
