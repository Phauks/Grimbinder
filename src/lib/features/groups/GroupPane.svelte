<script lang="ts">
	import type { Snippet } from 'svelte';
	import ChatHead, { type ChatBack } from '#lib/features/voice/chat/ChatHead.svelte';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import { moreGlow } from '#lib/ui/more-glow.ts';

	/** One of a group's own places, open beside its channels: its head as a chat's, then sections. */
	interface Props {
		title: string;
		icon: IconSlot;
		/** The group's name. */
		name: string;
		back?: ChatBack;
		children: Snippet;
	}
	let { title, icon, name, back, children }: Props = $props();
</script>

<section aria-label={title} data-testid="group-pane">
	<ChatHead {title} subtitle={name} {icon} {back} />
	<div class="scroll" {@attach moreGlow}>{@render children()}</div>
</section>

<style>
	section {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		grid-template-rows: auto minmax(0, 1fr);
		min-block-size: 0;
	}
	.scroll {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		align-content: start;
		gap: var(--space-5);
		overflow-y: auto;
		padding: var(--space-3) var(--page-gutter) var(--space-6);
	}
</style>
