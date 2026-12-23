<script lang="ts">
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import type { ChatCards } from './chat-cards.svelte.ts';

	/** The pickers behind the + beside a chat's field, each downloaded when first opened. */
	let { cards, wide }: { cards: ChatCards; wide: boolean } = $props();
</script>

<LazyDialog
	load={() => import('#lib/features/modes/ScriptChooser.svelte')}
	bind:open={cards.pickingScript}
	onpick={(choice) => cards.sendScript(choice)}
/>
<LazyDialog
	load={() => import('./PickWorkshopItem.svelte')}
	bind:open={cards.pickingItem}
	{wide}
	onpick={(item) =>
		void cards.send(async () => ({ kind: 'workshop', target: item.id, title: item.name }))}
/>
