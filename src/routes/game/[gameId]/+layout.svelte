<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import { roomHost } from '#lib/features/room/host.svelte.ts';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import TransferAskDialog from '#lib/features/room/TransferAskDialog.svelte';
	import type { LayoutProps } from './$types';

	let { params, children }: LayoutProps = $props();

	// A slow game has a room of its own, gone to before any of the game's screens opens one.
	$effect.pre(() => {
		const { gameId } = params;
		untrack(() => roomHost().useRoomOf(gameId));
	});
	onDestroy(() => roomHost().useRoomOf(undefined));

	const { storytellers } = roomHost();
</script>

{@render children()}
<!-- Room transfer's question to the Storyteller's device, on every screen of the game. -->
<TransferAskDialog />
<!-- Two Storytellers changed the same thing at once. -->
<LazyDialog
	load={() => import('#lib/features/grimoire/ClashDialog.svelte')}
	bind:open={
		() => !!storytellers.link?.clashes.length, (on) => !on && storytellers.link?.decide(false)
	}
	link={storytellers.link}
/>
