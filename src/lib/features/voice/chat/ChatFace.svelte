<script lang="ts">
	import Icon from '#lib/ui/icons/Icon.svelte';
	import AvatarFace from '#lib/ui/seating/AvatarFace.svelte';

	/**
	 * A chat's or a speaker's face in chat: a person's picture or initial, or the room icon for a
	 * chat many people read.
	 */
	interface Props {
		name: string;
		picture?: string;
		/** A chat for many people (Town, a room, the spectators): the room icon. */
		group?: boolean;
		size?: 'small' | 'medium';
	}
	let { name, picture, group = false, size = 'medium' }: Props = $props();
</script>

<span class="face {size}" class:group aria-hidden="true">
	{#if group}<Icon name="players" />{:else}<AvatarFace avatar="initials" {name} {picture} />{/if}
</span>

<style>
	.face {
		display: inline-grid;
		place-items: center;
		flex: none;
		border-radius: 50%;
		overflow: hidden;
	}
	.small {
		inline-size: 2rem;
		block-size: 2rem;
	}
	.medium {
		inline-size: 2.75rem;
		block-size: 2.75rem;
	}
	.group {
		background: var(--chat-bubble);
		color: var(--heading);
		font-size: 1.3em;
	}
</style>
