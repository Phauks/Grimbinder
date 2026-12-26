<script lang="ts">
	import type { ComponentProps, Snippet } from 'svelte';
	import type { WorkshopItem } from '#lib/core/workshop/workshop.ts';
	import { fadeMore } from '#lib/ui/fade-more.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import SideScrollbar from '#lib/ui/primitives/SideScrollbar.svelte';
	import DiscoverCard from './DiscoverCard.svelte';

	/**
	 * One row of Discover (plan M206): a heading, what goes at its end, and `size` cards across a
	 * laptop, which scroll sideways where they don't fit. It is as tall while it loads and with
	 * nothing in it, so nothing under it moves.
	 */
	interface Props extends Pick<ComponentProps<typeof DiscoverCard>, 'look' | 'library'> {
		title: string;
		/** Undefined while they load. */
		items: readonly WorkshopItem[] | undefined;
		size: number;
		/** What it says with no items. */
		none: string;
		aside?: Snippet;
		testid: string;
	}
	let { title, items, size, none, look = 'picture', library, aside, testid }: Props = $props();
	let row = $state<HTMLElement>();
</script>

<PageSection {title} {aside}>
	<div class="shelf" data-testid={testid}>
		<ul
			bind:this={row}
			class={look}
			style:--across={size}
			aria-label={title}
			aria-busy={!items}
			class:empty={items?.length === 0}
			{@attach fadeMore}
		>
			{#if items?.length}
				{#each items as item (item.id)}<DiscoverCard {item} {look} {library} />{/each}
			{:else}
				{#each { length: size }, n (n)}<DiscoverCard {look} {library} />{/each}
			{/if}
		</ul>
		<SideScrollbar {row} label={title} />
		{#if items?.length === 0}
			<div class="none"><NoneState icon="library" text={none} /></div>
		{/if}
	</div>
</PageSection>

<style>
	.shelf {
		position: relative;
		container: discover-row / inline-size;
	}
	ul {
		position: relative;
		display: grid;
		grid-template-columns: repeat(var(--across), minmax(0, 1fr));
		gap: var(--space-3);
		margin: 0;
		padding: 0;
		list-style: none;
		scrollbar-width: none;
	}
	/* The cards it would hold still give it its height. */
	ul.empty {
		visibility: hidden;
	}
	.none {
		position: absolute;
		inset: 0;
		display: grid;
		align-items: center;
	}
	@container discover-row (max-width: 58rem) {
		ul {
			display: flex;
			overflow-x: auto;
			/* Room for a mouse's scroll bar under the cards. */
			padding-bottom: var(--space-3);
		}
		ul > :global(li) {
			flex: 0 0 clamp(9.5rem, 44%, 13rem);
		}
		ul.words > :global(li) {
			flex-basis: min(18rem, 78%);
		}
	}
</style>
