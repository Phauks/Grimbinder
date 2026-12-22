<script lang="ts">
	import type { Snippet } from 'svelte';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';

	/** What opens over Messages: a dialog where there is room, a phone's sheet where not. */
	interface Props {
		open: boolean;
		wide: boolean;
		title: string;
		children: Snippet;
	}
	let { open = $bindable(), wide, title, children }: Props = $props();
</script>

{#if wide}
	<Dialog bind:open {title}>{@render children()}</Dialog>
{:else}
	<BottomSheet bind:open {title}>{@render children()}</BottomSheet>
{/if}
