<script lang="ts">
	import type { Snippet } from 'svelte';
	import Collapsible from '#lib/ui/primitives/Collapsible.svelte';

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
		 * A raised panel with its heading inside, ruled off from its content, so a group of
		 * controls reads as one block (New game, Trevor 2026-12-17: option A, "Cards").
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
</script>

<!-- One section of a Page: a heading at the one section size, its optional aside, its content. -->
{#if collapsible}
	<Collapsible {title} {level} {storageKey} {forceOpen} {aside} {count} {defaultOpen}>
		{#if children}<div class="body">{@render children()}</div>{/if}
	</Collapsible>
{:else}
	<section class="page-section" class:card class:scroll aria-labelledby="{id}-title">
		<div class="head">
			<svelte:element this={`h${level}`} id="{id}-title" class="title">{title}</svelte:element>
			{#if aside}<div class="aside">{@render aside()}</div>{/if}
		</div>
		{#if children}<div class="body" data-column-scroll={scroll ? '' : undefined}>
				{@render children()}
			</div>{/if}
	</section>
{/if}

<style>
	.page-section {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-2);
	}
	.head {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--tap-target);
	}
	.title {
		flex: 1;
		min-width: 0;
		margin: 0;
		font-size: var(--section-title-size);
	}
	.aside {
		flex: none;
	}
	.body {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-3);
	}
	.body > :global(*) {
		min-width: 0;
	}
	.card {
		gap: 0;
		background: var(--card-background);
		border: var(--card-border);
		border-radius: var(--card-radius);
		box-shadow: var(--shadow);
	}
	.card .head {
		min-height: calc(var(--tap-target) + var(--space-2));
		padding: var(--space-1) var(--space-3);
		border-bottom: var(--card-border);
	}
	.card .body {
		padding: var(--space-3);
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
