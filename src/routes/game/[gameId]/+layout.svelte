<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import { roomHost } from '#lib/features/room/host.svelte.ts';
	import TransferAskDialog from '#lib/features/room/TransferAskDialog.svelte';
	import type { LayoutProps } from './$types';

	let { params, children }: LayoutProps = $props();

	// A slow game has a room of its own, gone to before any of the game's screens opens one.
	$effect.pre(() => {
		const { gameId } = params;
		untrack(() => roomHost().useRoomOf(gameId));
	});
	onDestroy(() => roomHost().useRoomOf(undefined));
</script>

{@render children()}
<!-- Room transfer's question to the Storyteller's device, on every screen of the game. -->
<TransferAskDialog />
