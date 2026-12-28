<script lang="ts">
	import { watchRootFont } from '#lib/ui/root-font.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import { channelCall } from './channel-call.svelte.ts';
	import ChannelButtons from './ChannelButtons.svelte';
	import ChannelCallView from './ChannelCallView.svelte';
	import ChannelTools from './ChannelTools.svelte';

	/**
	 * The call this device is in, large, over the editor it goes on beside: everyone's faces with
	 * Report and Block, a shared screen, and the call's buttons.
	 */
	let { open = $bindable(false) }: { open?: boolean } = $props();
	const held = $derived(channelCall.held);
	const call = $derived(held?.main);
	const rem = watchRootFont();
	let width = $state(0);

	$effect(() => {
		if (!call) open = false;
	});
</script>

<Dialog
	bind:open
	size="full"
	scroll={false}
	title={channelCall.place?.name ?? ''}
	description={channelCall.place?.group}
>
	{#snippet headActions()}{#if held && call}<ChannelTools {held} {call} />{/if}{/snippet}
	{#if held && call}
		<div class="call" bind:clientWidth={width} data-testid="channel-dialog">
			<ChannelCallView {held} {call} wide={width > 40 * rem.current} />
			<div class="buttons"><ChannelButtons {call} /></div>
		</div>
	{/if}
</Dialog>

<style>
	.call {
		display: grid;
		flex: 1;
		grid-template-columns: minmax(0, 1fr);
		grid-template-rows: minmax(0, 1fr) auto;
		min-block-size: 0;
		block-size: 100%;
	}
	.buttons {
		display: flex;
		justify-content: center;
		gap: var(--space-3);
		padding: var(--space-3);
	}
</style>
