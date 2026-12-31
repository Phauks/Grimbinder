<script lang="ts">
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import type { Snippet } from 'svelte';
	import Collapsible from '#lib/ui/primitives/Collapsible.svelte';
	import Panel from './Panel.svelte';
	import { inPanel } from './panel.ts';

	interface Props {
		title: string;
		/** Heading level: 2 for a section of the page, 3 inside another section. */
		level?: 2 | 3;
		/** Opens and closes from its header, remembered on this device under this key. */
		collapsible?: boolean;
		storageKey?: string;
		/** Shown open whatever was remembered (while a search is typed). */
		forceOpen?: boolean;
		/** Extra content at the end of the header row (a count, a button). */
		aside?: Snippet;
		/** A collapsible section's item count, shown beside its title while closed. */
		count?: number;
		/** A collapsible section that starts closed. */
		defaultOpen?: boolean;
		/**
		 * In a raised panel, its heading inside, so a group of controls reads as one block (New
		 * game, Trevor 2026-12-17: option A, "Cards"). Several in one `Panel` share its box, a
		 * line between them (Trevor, 2026-12-23: "One panel"); one on its own has a panel to itself.
		 */
		card?: boolean;
		/** A card no taller than its box, its content scrolling under the heading. */
		scroll?: boolean;
		/** Left out for a section that is only its header (a heading and its button). */
		children?: Snippet;
	}

	let {
		title,
		level = 2,
		collapsible = false,
		storageKey,
		forceOpen = false,
		aside,
		count,
		defaultOpen = true,
		card = false,
		scroll = false,
		children
	}: Props = $props();
	const id = $props.id();
	const joined = inPanel();
</script>

{#snippet section()}
	<section class="page-section" class:card class:scroll aria-labelledby="{id}-title">
		<div class="head">
			<svelte:element
				this={`h${level}`}
				id="{id}-title"
				class="title"
				class:sign-title={level === 2}>{title}</svelte:element
			>
			{#if aside}<div class="aside">{@render aside()}</div>{/if}
		</div>
		{#if children}<div class="body" data-column-scroll={scroll ? '' : undefined} {@attach moreGlow}>
				{@render children()}
			</div>{/if}
	</section>
{/snippet}

<!-- One section of a Page: a heading at the one section size, its optional aside, its content. -->
{#if collapsible}
	<Collapsible
		{title}
		{level}
		ofPage={level === 2}
		{storageKey}
		{forceOpen}
		{aside}
		{count}
		{defaultOpen}
	>
		{#if children}<div class="body">{@render children()}</div>{/if}
	</Collapsible>
{:else if card && !joined}
	<Panel {scroll}>{@render section()}</Panel>
{:else}
	{@render section()}
{/if}

<style>
	.page-section {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-2);
	}
	.head {
		display: flex;
		/* A button too wide to stand beside the title goes under it (large text on a small phone). */
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--tap-target);
	}
	.title {
		flex: 1;
		min-width: min-content;
		margin: 0;
		font-size: var(--section-title-size);
	}
	.title.sign-title {
		font-size: var(--section-sign-size);
	}
	.aside {
		flex: none;
		max-width: 100%;
	}
	.body {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-3);
	}
	.body > :global(*) {
		min-width: 0;
	}
	/* The panel draws the box; the heading sits close to what it names. */
	.card {
		gap: 0;
	}
	.card .head {
		padding: var(--space-2) var(--panel-inset) 0;
	}
	/* A list of choices runs to the panel's edges, ruled off by its lines alone. */
	.card .body {
		--choice-list-reach: calc(-1 * var(--panel-inset));
		--choice-list-inset: var(--panel-inset);
		--choice-list-side: 0;
		--choice-list-radius: 0;
		padding: var(--space-1) var(--panel-inset) var(--space-4);
	}
	.scroll {
		min-height: 0;
		max-height: 100%;
		grid-template-rows: auto minmax(0, 1fr);
	}
	/* No overscroll containment: on a phone, where the card is as tall as its content, a
	   swipe over it must still scroll the page (Trevor, 2026-12-18). */
	.scroll .body {
		position: relative;
		overflow-y: auto;
	}
</style>
