<script lang="ts">
	import Icon from '#lib/ui/icons/Icon.svelte';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import ItemRow from '#lib/ui/layout/ItemRow.svelte';

	/** Who made each thing that ships with the app: a row each, linking to its own page. */
	let {
		rows
	}: {
		rows: readonly { icon: IconSlot; name: string; line: string; href: `https://${string}` }[];
	} = $props();
</script>

<ul>
	{#each rows as row (row.href)}
		<ItemRow icon={row.icon} name={row.name} line={row.line} href={row.href} wrap>
			{#snippet state()}<Icon name="openInNewTab" />{/snippet}
		</ItemRow>
	{/each}
</ul>

<style>
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
</style>
