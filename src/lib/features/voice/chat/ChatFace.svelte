<script lang="ts">
	import Icon from '#lib/ui/icons/Icon.svelte';
	import PersonAvatar from '#lib/features/friends/PersonAvatar.svelte';
	import type { RowPerson } from '#lib/core/protocol/friends/friends-protocol.ts';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import AvatarFace from '#lib/ui/seating/AvatarFace.svelte';

	/**
	 * A chat's or a speaker's face in chat: a person's picture or initial, or the room icon for a
	 * chat many people read, or `icon` for what isn't a chat (the room's rules). An account's chat
	 * shows its people's avatars instead: one, or the first two of several.
	 */
	interface Props {
		name: string;
		picture?: string;
		/** A chat for many people (Town, a room, the spectators): the room icon. */
		group?: boolean;
		icon?: IconSlot;
		size?: 'small' | 'medium';
		profiles?: readonly (RowPerson | null)[];
	}
	let { name, picture, group = false, icon, size = 'medium', profiles }: Props = $props();
</script>

<span
	class="face {size}"
	class:group={!profiles?.length && (group || icon)}
	class:profiles={!!profiles?.length}
	class:several={(profiles?.length ?? 0) > 1}
	aria-hidden="true"
>
	{#if profiles?.length}{#each profiles.slice(0, 2) as profile, i (i)}<span class="profile"
				><PersonAvatar person={profile} /></span
			>{/each}{:else if group || icon}<Icon name={icon ?? 'players'} />{:else}<AvatarFace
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
	.profiles {
		position: relative;
		overflow: visible;
	}
	.profile {
		display: grid;
		box-sizing: border-box;
		inline-size: 100%;
		block-size: 100%;
		border-radius: 50%;
		background: var(--chat-bubble);
	}
	/* Two people, one behind the other. */
	.several .profile {
		position: absolute;
		inset-block-start: 0;
		inset-inline-end: 0;
		inline-size: 68%;
		block-size: 68%;
	}
	.several .profile + .profile {
		inset-block: auto 0;
		inset-inline: 0 auto;
		box-shadow: 0 0 0 0.12rem var(--surface);
	}
	.group {
		background: var(--chat-bubble);
		color: var(--heading);
		font-size: 1.3em;
	}
</style>
