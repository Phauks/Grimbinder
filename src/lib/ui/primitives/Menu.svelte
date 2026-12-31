<script lang="ts" module>
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';

	/** One row of a menu. */
	export interface MenuEntry {
		value: string;
		label: string;
		icon?: IconSlot;
		/** Shown but not usable now (Grim view before the room has a password). */
		disabled?: boolean;
		/** How many it holds, in a badge after its label; none for 0. */
		count?: number;
		/** The count in the accent colour, when it needs attention. */
		warn?: boolean;
		/** Starts a new group, with a line over it. */
		divider?: boolean;
		/** Deletes something for good: the row is red, as a danger button is. */
		danger?: boolean;
		onSelect: () => void;
	}
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Menu } from '@ark-ui/svelte/menu';
	import { Portal } from '@ark-ui/svelte/portal';
	import { useOverlayLook } from './overlay-look.ts';
	import { usePortalTarget } from './portal-target.ts';
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import CountBadge from './CountBadge.svelte';
	import { onLayerOpen } from './layers.ts';
	import { inNamedRow } from './named-buttons.ts';
	import { useLook } from '#lib/ui/themes/look.ts';

	/**
	 * A menu behind an icon button, such as ⋯ (Trevor, 2026-10-26: "make them actual menu
	 * buttons"): a short list of actions, one row each, that opens on demand and closes on a
	 * pick. Drawn as Select's list is, so the two read as one family.
	 */
	interface Props {
		/** The button's accessible name, also its tooltip. */
		label: string;
		/** The words on the button in a row that shows names (named-buttons.ts): part of `label`. */
		short?: string;
		icon?: IconSlot;
		items: MenuEntry[];
		/** Nothing to open for now, such as before signing in; the button keeps its place. */
		disabled?: boolean;
		/** Open; bound to open it from elsewhere (a held reminder's right-click). */
		open?: boolean;
		/** Where the list opens from the button: below it, or above it near a screen's foot. */
		placement?: 'bottom-end' | 'top';
		/**
		 * The button's face in place of the icon, as wide as it needs (Game over's pill,
		 * Trevor 2026-11-15); `label` stays its accessible name.
		 */
		trigger?: Snippet;
		/** Attributes for the button, such as a test id. */
		triggerAttrs?: Record<string, string | undefined>;
	}

	let {
		label,
		short = label,
		icon = 'more',
		items,
		disabled = false,
		open = $bindable(false),
		placement = 'bottom-end',
		trigger,
		triggerAttrs
	}: Props = $props();
	/**
	 * The list goes to the body (or a full-screen view, portal-target.ts), so no stacking
	 * context round the control, such as a pinned header, can draw over it (Trevor,
	 * 2026-11-02: Add late player's Players list under the counts and Townsfolk).
	 */
	const portalTarget = usePortalTarget();
	const overlayLook = useOverlayLook();
	const look = useLook();
	const named = inNamedRow();

	// A dialog or sheet opening over the page closes the menu, as Select's list does.
	$effect(() => {
		if (open) return onLayerOpen(() => (open = false));
	});
</script>

<Menu.Root
	{open}
	onOpenChange={(details) => (open = details.open)}
	onSelect={(details) => items.find((item) => item.value === details.value)?.onSelect()}
	positioning={{ strategy: 'fixed', placement, fitViewport: true, gutter: 4 }}
	lazyMount
	unmountOnExit
>
	<Menu.Trigger
		aria-label={label}
		title={label}
		{disabled}
		data-wide={trigger ? '' : undefined}
		data-named={named && !trigger ? look.current.buttons : undefined}
		{...triggerAttrs}
		>{#if trigger}{@render trigger()}{:else}<span
				class="face"
				data-more={icon === 'more' ? '' : undefined}><Icon name={icon} /></span
			>{#if named}<span class="name">{short}<Icon name="expand" /></span>{/if}{/if}</Menu.Trigger
	>
	<Portal container={portalTarget()}
		><Menu.Positioner>
			<Menu.Content {...overlayLook()} {@attach moreGlow}>
				{#each items as item, at (item.value)}
					{#if item.divider && at}<Menu.Separator />{/if}
					<Menu.Item
						value={item.value}
						disabled={item.disabled}
						data-danger={item.danger ? '' : undefined}
						>{#if item.icon}<Icon name={item.icon} />{/if}{item.label}{#if item.count}<CountBadge
								count={item.count}
								warn={item.warn}
							/>{/if}</Menu.Item
					>
				{/each}
			</Menu.Content>
		</Menu.Positioner></Portal
	>
</Menu.Root>

<style>
	/* The icon button's look (IconButton.svelte). */
	:global([data-scope='menu'][data-part='trigger']) {
		display: grid;
		place-items: center;
		width: var(--tap-target);
		height: var(--tap-target);
		padding: 0;
		border: 0;
		border-radius: var(--radius-full);
		background: none;
		color: var(--on-surface);
		cursor: pointer;
		touch-action: manipulation;
	}
	.face {
		display: grid;
	}
	/* Its name beside the icon, or in place of the ⋯, as a quiet Button, while the row has room
	   (fit-bar.ts). */
	.name {
		display: none;
		align-items: center;
		gap: var(--space-2);
	}
	:global([data-names] [data-scope='menu'][data-part='trigger'][data-named]) {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		width: auto;
		padding: 0 var(--space-3);
		border-radius: var(--button-radius);
		box-shadow: var(--button-ring);
		font: var(--button-font);
		white-space: nowrap;
	}
	:global([data-names] [data-scope='menu'][data-part='trigger'][data-named='pill']) {
		border-radius: var(--radius-full);
	}
	:global([data-names] [data-scope='menu'][data-part='trigger'][data-named='plate']) {
		border-radius: 0;
	}
	:global([data-names]) .name {
		display: inline-flex;
	}
	:global([data-names]) .face[data-more]:not(:only-child) {
		display: none;
	}
	:global([data-scope='menu'][data-part='trigger'][data-wide]) {
		display: flex;
		align-items: center;
		width: auto;
	}
	:global([data-scope='menu'][data-part='trigger']:is(:active, [data-state='open'])) {
		background: var(--surface-selected);
	}
	:global([data-scope='menu'][data-part='trigger']:disabled) {
		opacity: 0.5;
		cursor: default;
	}
	:global([data-scope='menu'][data-part='trigger']:focus-visible) {
		outline: 3px solid var(--focus);
		outline-offset: 2px;
	}
	:global([data-scope='menu'][data-part='positioner']) {
		z-index: var(--z-popover);
	}
	/* Select's list: the dialog colours, card edge and shadow. */
	:global([data-scope='menu'][data-part='content']) {
		min-width: calc(12 * var(--u));
		/* A long list on a short screen scrolls inside itself; the room is Ark's own measure. */
		max-height: var(--available-height);
		overflow-y: auto;
		overscroll-behavior: contain;
		padding: var(--space-1);
		border: var(--card-border);
		border-radius: var(--card-radius);
		background: var(--dialog-background);
		color: var(--dialog-color);
		box-shadow: var(--shadow);
		outline: none;
	}
	:global([data-scope='menu'][data-part='separator']) {
		margin: var(--space-1) 0;
		border: 0;
		border-top: 1px solid var(--border);
	}
	:global([data-scope='menu'][data-part='item']) {
		display: flex;
		align-items: center;
		min-height: var(--tap-target);
		gap: var(--space-2);
		padding: var(--space-1) var(--space-3);
		border-radius: var(--radius-sm);
		font-family: var(--font-control);
		cursor: pointer;
		touch-action: manipulation;
	}
	:global([data-scope='menu'][data-part='item'][data-highlighted]) {
		background: var(--surface-selected);
	}
	/* Filled, as red words on a dark menu were hard to read (Trevor, 2026-10-22). */
	:global([data-scope='menu'][data-part='item'][data-danger]) {
		background: var(--danger);
	}
	:global([data-scope='menu'][data-part='item'][data-danger][data-highlighted]) {
		box-shadow: inset 0 0 0 0.125rem currentcolor;
	}
	:global([data-scope='menu'][data-part='item'][data-disabled]) {
		opacity: 0.5;
		cursor: default;
	}
</style>
