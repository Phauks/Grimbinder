<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Menu, { type MenuEntry } from '#lib/ui/primitives/Menu.svelte';

	/**
	 * A Library row's ⋯. Only the row it was opened on has a real menu, since a long list would
	 * otherwise build one for every row; the others have a button that looks the same.
	 */
	interface Props {
		/** The row's name. */
		name: string;
		/** This row's actions, once its ⋯ was tapped. */
		items: MenuEntry[] | undefined;
		/** Kept in place but unusable, while rows are being ticked. */
		hidden: boolean;
		open: boolean;
		onopen: () => void;
		onclose: () => void;
	}

	let { name, items, hidden, open, onopen, onclose }: Props = $props();
	const label = $derived(t('library.moreFor', { name }));
</script>

<span class="more" class:hidden inert={hidden}>
	{#if items}
		<Menu {label} {items} bind:open={() => open, (value) => (value ? onopen() : onclose())} />
	{:else}
		<IconButton icon="more" {label} aria-haspopup="menu" onclick={onopen} />
	{/if}
</span>

<style>
	.more {
		display: grid;
		color: var(--on-surface-muted);
	}
	.hidden {
		visibility: hidden;
	}
	.more :global(button) {
		color: inherit;
	}
</style>
