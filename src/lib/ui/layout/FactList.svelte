<script lang="ts" module>
	import type { ResolvedPathname } from '$app/types';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';

	export interface Fact {
		icon: IconSlot;
		name: string;
		text: string;
		/** Where the rest of it is written, as words and an address. */
		link?: { text: string; href: ResolvedPathname };
	}
</script>

<script lang="ts">
	import Icon from '#lib/ui/icons/Icon.svelte';

	let { facts }: { facts: readonly Fact[] } = $props();
</script>

<!-- Short facts in a section, each an icon beside its name and a sentence or two: what the app
     does (About) and how it is kept secure (Security and rules). -->
<ul>
	{#each facts as fact (fact.name)}
		<li>
			<span class="icon"><Icon name={fact.icon} /></span>
			<div>
				<h3>{fact.name}</h3>
				<p>
					{fact.text}
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the caller resolves it -->
					{#if fact.link}<a href={fact.link.href}>{fact.link.text}</a>{/if}
				</p>
			</div>
		</li>
	{/each}
</ul>

<style>
	ul {
		display: grid;
		gap: var(--space-4);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: var(--space-3);
	}
	.icon {
		color: var(--heading);
		font-size: 1.5em;
		line-height: 1;
	}
	h3 {
		color: var(--on-surface);
		margin: 0 0 0.2em;
		font-size: 1.05rem;
		line-height: calc(1.3 * var(--line-spacing));
	}
	p {
		margin: 0;
	}
</style>
