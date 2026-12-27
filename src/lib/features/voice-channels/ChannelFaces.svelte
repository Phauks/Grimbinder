<script lang="ts">
	import type { ChannelFace } from '#lib/core/sync/voice-channel.ts';
	import PersonAvatar from '#lib/features/friends/PersonAvatar.svelte';

	/** Who is in a voice channel, small and in one line: the first `most`, then how many more. */
	interface Props {
		people: readonly ChannelFace[];
		/** Who talks now, by username, where this device hears them. */
		speaking?: readonly (string | undefined)[];
		most?: number;
	}
	let { people, speaking = [], most = 4 }: Props = $props();
	const more = $derived(people.length - most);
</script>

<span class="faces" aria-hidden="true" data-testid="channel-faces">
	{#each people.slice(0, most) as { username, icon } (username)}
		<span class="face" data-speaking={speaking.includes(username) || undefined}
			><PersonAvatar person={{ username, icon }} /></span
		>
	{/each}
	{#if more > 0}<span class="more">+{more}</span>{/if}
</span>

<style>
	.faces {
		display: inline-flex;
		flex: none;
		align-items: center;
	}
	.face {
		display: grid;
		box-sizing: border-box;
		inline-size: 1.75rem;
		block-size: 1.75rem;
		border-radius: 50%;
		background: var(--chat-bubble);
		box-shadow: 0 0 0 0.12rem var(--surface);
	}
	.face + .face {
		margin-inline-start: -0.5rem;
	}
	.face[data-speaking] {
		z-index: var(--z-above);
		box-shadow: 0 0 0 0.15rem var(--call-speaking);
	}
	.more {
		margin-inline-start: var(--space-1);
		color: var(--on-surface-muted);
		font-size: 0.85rem;
	}
</style>
