<script lang="ts">
	import Icon from '#lib/ui/icons/Icon.svelte';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import AvatarFace from '#lib/ui/seating/AvatarFace.svelte';

	/**
	 * A chat's or a speaker's face in chat: a person's picture or initial, or the room icon for a
	 * chat many people read, or `icon` for what isn't a chat (the room's rules).
	 */
	interface Props {
		name: string;
		picture?: string;
		/** A chat for many people (Town, a room, the spectators): the room icon. */
		group?: boolean;
		icon?: IconSlot;
		size?: 'small' | 'medium';
	}
	let { name, picture, group = false, icon, size = 'medium' }: Props = $props();
</script>

<span class="face {size}" class:group={group || icon} aria-hidden="true">
	{#if group || icon}<Icon name={icon ?? 'players'} />{:else}<AvatarFace
			avatar="initials"
			{name}
			{picture}
		/>{/if}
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
