<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLButtonAttributes } from 'svelte/elements';
	import type { ResolvedPathname } from '$app/types';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import { useLook } from '#lib/ui/themes/look.ts';

	interface Props extends HTMLButtonAttributes {
		icon?: IconSlot;
		/**
		 * Renders a link styled as a button; pass a path from `resolve()` in `$app/paths`, or an
		 * https address, which opens in a new tab.
		 */
		href?: ResolvedPathname | `https://${string}` | `mailto:${string}`;
		/** A page of ours in a new tab, where leaving this one would drop a game or a call. */
		newTab?: boolean;
		/**
		 * `solid`, `accent` and `danger` are raised keys; `quiet` is an outline (Trevor, 2026-12-22).
		 * `accent` is the one main action in a group (e.g. Refresh).
		 */
		/**
		 * `danger` marks a destructive action: a red fill, with the text colour of every other
		 * button (Trevor, 2026-10-16; 2026-10-22: red text on a dark menu was hard to read).
		 */
		/**
		 * `field` opens a picker (Special rules, Restricted characters) and looks like the
		 * drop-downs and chips beside it (Trevor, 2026-10-19: it "looks different from other
		 * button on page").
		 */
		variant?: 'solid' | 'quiet' | 'accent' | 'danger' | 'field';
		/**
		 * `start` puts the icon and label at the start, as a column of menu buttons needs; a label
		 * that wraps stays at the start too (Trevor, 2026-11-06).
		 */
		align?: 'center' | 'start';
		children: Snippet;
	}

	let {
		icon,
		href,
		newTab = false,
		variant = 'solid',
		align = 'center',
		children,
		...rest
	}: Props = $props();
	const look = useLook();
	/** The theme's button style; a field keeps the drop-downs' look. */
	const style = $derived(variant === 'field' ? undefined : look.current.buttons);
	const away = $derived(newTab || !!href?.startsWith('https://'));
	// A link keeps only the data attributes (test ids, data-way-back) and its accessible name
	// (aria-label): button attributes such as `disabled` mean nothing on it.
	const linkData = $derived(
		Object.fromEntries(
			Object.entries(rest).filter(([key]) => key.startsWith('data-') || key.startsWith('aria-'))
		)
	);
</script>

{#if href}
	<!-- eslint-disable svelte/no-navigation-without-resolve -- href is already resolved, https or mailto -->
	<a
		class="button"
		data-variant={variant}
		data-align={align}
		data-style={style}
		{href}
		target={away ? '_blank' : undefined}
		rel={away ? 'noopener noreferrer' : undefined}
		{...linkData}
	>
		{#if icon}<Icon name={icon} />{/if}
		<span>{@render children()}</span>
	</a>
	<!-- eslint-enable svelte/no-navigation-without-resolve -->
{:else}
	<button
		class="button"
		data-variant={variant}
		data-align={align}
		data-style={style}
		type="button"
		{...rest}
	>
		{#if icon}<Icon name={icon} />{/if}
		<span>{@render children()}</span>
	</button>
{/if}

<style>
	.button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: var(--space-2);
		min-height: var(--tap-target);
		padding: 0 var(--space-4);
		border: 0;
		border-radius: var(--button-radius);
		background: var(--button-background);
		color: var(--button-color);
		/* An edge on every surface, so no button blends into what's behind it. */
		box-shadow: var(--button-ring);
		font: var(--button-font);
		text-decoration: none;
		cursor: pointer;
	}
	/* A <button> centres its text, so a wrapped label would sit apart from its icon. */
	.button[data-align='start'] {
		justify-content: flex-start;
		text-align: start;
	}
	.button[data-variant='quiet'] {
		background: transparent;
		color: inherit;
	}
	/* The drop-down trigger's look (Select.svelte), label at the start. */
	.button[data-variant='field'] {
		justify-content: flex-start;
		padding: var(--space-1) var(--space-3);
		border: var(--control-border);
		border-radius: var(--card-radius);
		background: var(--choice-background);
		color: var(--choice-color);
		box-shadow: none;
		font-family: var(--font-control);
		text-align: left;
	}
	.button:is([data-variant='solid'], [data-variant='accent'], [data-variant='danger']) {
		--button-key: var(--button);
		--button-key-edge: var(--button-edge);
		--button-key-shade: var(--button-shade);
		background: var(--button-key);
		box-shadow:
			var(--button-shine),
			inset 0 0 0 1px var(--button-key-edge),
			0 var(--button-lip) 0 var(--button-key-shade);
	}
	.button[data-variant='danger'] {
		--button-key: var(--danger);
		--button-key-edge: var(--danger-edge);
		--button-key-shade: var(--danger-shade);
	}
	.button[data-variant='accent'] {
		--button-key: var(--accent);
		--button-key-edge: var(--accent-edge);
		--button-key-shade: var(--accent-shade);
		color: var(--on-accent);
	}
	.button:hover {
		filter: brightness(1.1);
	}
	.button[data-variant='quiet']:hover {
		filter: none;
		/* A wash of the button's own text colour, so the label reads on any surface and in any
		   theme (Trevor, 2026-10-18: a hovered Cancel was hard to read on a sheet). */
		background: var(--surface-hover);
	}
	/* Down by its lip while pressed. */
	.button:active {
		transform: translateY(var(--button-lip));
	}
	.button:is([data-variant='solid'], [data-variant='accent'], [data-variant='danger']):active {
		box-shadow:
			var(--button-sunk),
			inset 0 0 0 1px var(--button-key-edge);
	}
	/* A switch (aria-pressed), when on: it stays down, as the icon button's (IconButton.svelte). */
	.button.button[aria-pressed='true'] {
		background: var(--surface-selected);
		color: var(--heading);
		box-shadow: var(--button-sunk), var(--button-ring);
	}
	/* Nothing to press: the outline alone, flat, so it never reads as the main action. */
	.button.button:disabled {
		background: none;
		color: var(--on-surface-muted);
		box-shadow: inset 0 0 0 1px var(--border);
		cursor: default;
		filter: none;
		transform: none;
	}
	/* The theme's other button styles (core/themes/styles.ts). Plate: flat, its corners cut, an
	   edge drawn inside the shape (tokens/components.css). */
	:where([data-style='plate']).button {
		position: relative;
	}
	.button[data-style='plate'] {
		--plate-line: var(--button-edge);
		border-radius: 0;
		clip-path: var(--plate-shape);
	}
	.button[data-style='plate']:where(
			[data-variant='solid'],
			[data-variant='accent'],
			[data-variant='danger']
		) {
		--plate-line: var(--button-key-edge);
	}
	.button[data-style='plate'][aria-pressed='true'] {
		--plate-line: var(--heading);
	}
	.button[data-style='plate']:disabled {
		--plate-line: var(--border);
	}
	.button[data-style='plate']::after {
		content: '';
		position: absolute;
		inset: 0;
		background: var(--plate-line);
		clip-path: var(--plate-edge);
		pointer-events: none;
	}
	.button[data-style='plate']:focus-visible::after {
		background: var(--focus);
		clip-path: var(--plate-ring);
	}
	/* Pill: flat and round, the plain button a wash of its text colour. */
	.button[data-style='pill'] {
		border-radius: var(--radius-full);
	}
	.button[data-style='pill']:where([data-variant='solid']) {
		background: var(--button-pill);
		color: var(--on-surface);
	}
	.button.button[data-style='pill'][aria-pressed='true'] {
		background: var(--accent-wash);
		box-shadow: inset 0 0 0 1px var(--heading);
	}
	/* Neither stands up, so neither has a lip to sink by. */
	.button.button:is([data-style='plate'], [data-style='pill']):is(
			[data-variant='solid'],
			[data-variant='accent'],
			[data-variant='danger']
		):not([aria-pressed='true'], :disabled) {
		box-shadow: none;
	}
	.button.button:is([data-style='plate'], [data-style='pill']):active:not(:disabled) {
		transform: none;
		filter: brightness(0.9);
	}
	.button.button[data-style='plate']:is([data-variant='quiet'], [aria-pressed='true'], :disabled) {
		box-shadow: none;
	}
</style>
