<script lang="ts">
	import type { RoomNeed } from '#lib/core/sync/room-needs.ts';
	import NeedsDialog from './NeedsDialog.svelte';
	import { unanswered } from './room-needs.svelte.ts';

	/**
	 * On a phone in room `code`: asks about the Workshop items its game uses that this player
	 * lacks and hasn't answered for yet, as soon as the room names them, so items the Storyteller
	 * adds mid-game are asked about too (Trevor, 2026-12-18).
	 */
	let { code, needs }: { code: string; needs: readonly RoomNeed[] | undefined } = $props();

	const asking = $derived(unanswered(code, needs));
	/** Closed with Cancel: asked again only when the room names something new. */
	let dismissed = $state('');
	const key = $derived(asking.map((n) => n.id).join(' '));
	let open = $derived(asking.length > 0 && key !== dismissed);
</script>

<NeedsDialog
	bind:open={
		() => open,
		(on) => {
			if (!on) dismissed = key;
		}
	}
	{code}
	needs={asking}
/>
