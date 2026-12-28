<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAnchorAttributes, HTMLButtonAttributes } from 'svelte/elements';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import { useLook } from '#lib/ui/themes/look.ts';
	import { inNamedRow } from './named-buttons.ts';

	interface Props extends HTMLButtonAttributes {
		icon: IconSlot;
		/** Accessible name; also shown as a tooltip on hover. */
		label: string;
		/** The words beside the icon in a row that shows names (named-buttons.ts): part of `label`. */
		short?: string;
		/** The button element, e.g. to anchor a popover. */
		ref?: HTMLButtonElement;
		/** Drawn instead of `icon`, e.g. the account's own profile icon. */
		face?: Snippet;
		/**
		 * A link with the same look and hover as every icon button, such as the dialog's X (Trevor,
		 * 2026-10-20): a route of this app, resolved by the caller, opens in this tab (the board from
		 * Players and Share, Trevor 2026-12-18), an outside page in a new one.
		 */
		href?: string;
		/** The link's `rel`; `noopener` unless given (e.g. `noopener noreferrer`). */
		rel?: string;
		/** Drawn with the quiet Button's edge, so it reads as something to tap (Trevor, 2026-10-20). */
		outlined?: boolean;
	}

	let {
		icon,
		label,
		short = label,
		ref = $bindable(),
		face,
		href,
		rel = 'noopener',
		outlined = false,
		...rest
	}: Props = $props();
	const look = useLook();
	const named = inNamedRow();
	const away = $derived(!href?.startsWith('/'));
	/** The theme's button style, for one drawn as a button. */
	const style = $derived(outlined ? look.current.buttons : undefined);
</script>

{#snippet words()}{#if named}<span class="name">{short}</span>{/if}{/snippet}
{#if href}
	<!-- eslint-disable svelte/no-navigation-without-resolve -->
	<a
		class="icon-button"
		data-outlined={outlined || undefined}
		data-style={style}
		data-named={named ? look.current.buttons : undefined}
		{href}
		target={away ? '_blank' : undefined}
		rel={away ? rel : undefined}
		aria-label={label}
		title={label}
		{...rest as HTMLAnchorAttributes}
	>
		{#if face}{@render face()}{:else}<Icon name={icon} />{/if}{@render words()}
	</a>
	<!-- eslint-enable svelte/no-navigation-without-resolve -->
{:else}
	<button
		bind:this={ref}
		class="icon-button"
		data-outlined={outlined || undefined}
		data-style={style}
		data-named={named ? look.current.buttons : undefined}
		type="button"
		aria-label={label}
		title={label}
		{...rest}
	>
		{#if face}{@render face()}{:else}<Icon name={icon} />{/if}{@render words()}
	</button>
{/if}

<style>
	.icon-button {
		/* A tap target keeps its size in a crowded row (a long app name beside the hamburger). */
		flex: none;
		display: grid;
		place-items: center;
		width: var(--tap-target);
		height: var(--tap-target);
		padding: 0;
		border: 0;
		border-radius: var(--radius-full);
		background: none;
		color: var(--on-surface);
		text-decoration: none;
		cursor: pointer;
	}
	/* The quiet Button's edge and corners (Button.svelte). */
	.icon-button[data-outlined] {
		border-radius: var(--button-radius);
		box-shadow: var(--button-ring);
	}
	.icon-button:active {
		background: var(--surface-selected);
	}
	/* A menu or list it opens (aria-expanded), while open. */
	.icon-button[aria-expanded='true'] {
		background: var(--surface-selected);
	}
	/* A switch (aria-pressed), when on: pressed in, as a Button that is on. */
	.icon-button[aria-pressed='true'] {
		background: var(--surface-selected);
		box-shadow: var(--button-sunk), var(--button-ring);
		color: var(--heading);
	}
	.icon-button:disabled {
		opacity: 0.5;
		cursor: default;
	}
	/* Its name beside the icon, as a quiet Button, while the row has room (fit-bar.ts). */
	.name {
		display: none;
	}
	:global([data-names]) .icon-button[data-named] {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		width: auto;
		padding: 0 var(--space-3);
		border-radius: var(--button-radius);
		font: var(--button-font);
		white-space: nowrap;
	}
	:global([data-names]) .icon-button[data-named]:not([aria-pressed='true']) {
		box-shadow: var(--button-ring);
	}
	:global([data-names]) .icon-button[data-named='pill'] {
		border-radius: var(--radius-full);
	}
	:global([data-names]) .icon-button[data-named='plate'] {
		border-radius: 0;
	}
	:global([data-names]) .name {
		display: inline;
	}
	/* The theme's other button styles, as Button draws them. */
	.icon-button[data-style='pill'] {
		border-radius: var(--radius-full);
	}
	:where([data-style='plate']).icon-button {
		position: relative;
	}
	.icon-button.icon-button[data-style='plate'] {
		border-radius: 0;
		box-shadow: none;
		clip-path: var(--plate-shape);
	}
	.icon-button[data-style='plate']::after {
		content: '';
		position: absolute;
		inset: 0;
		background: var(--button-edge);
		clip-path: var(--plate-edge);
		pointer-events: none;
	}
	.icon-button[data-style='plate'][aria-pressed='true']::after {
		background: var(--heading);
	}
	.icon-button[data-style='plate']:focus-visible::after {
		background: var(--focus);
		clip-path: var(--plate-ring);
	}
</style>
