<script lang="ts">
	import type { ProfileLook } from '#lib/core/profile/look.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import ProfileIcon from '#lib/features/account/ProfileIcon.svelte';
	import { ownLook } from '#lib/features/player/own-look.svelte.ts';
	import Avatar from '#lib/ui/seating/Avatar.svelte';
	import type { RowPerson } from '#lib/core/protocol/friends/friends-protocol.ts';
	import { friends } from './friends.svelte.ts';

	/**
	 * An account in a row: a friend's own picture in their laurel (Trevor, 2026-12-22), and your
	 * own from the Profile on this device (2026-12-25), else the profile icon they chose, else
	 * their initials. Someone who isn't a friend shows only the last two, and nobody (a game with
	 * no host yet) a figure.
	 */
	interface Props {
		person: RowPerson | null;
		/** How they look, where the caller knows: another account signed in on this device. */
		look?: ProfileLook;
	}
	let { person, look: known }: Props = $props();
	const look = $derived.by(() => {
		if (known || !person?.id) return known;
		return person.id === account.user?.id ? ownLook() : friends.look(person.id);
	});
</script>

{#snippet icon()}<ProfileIcon icon={person?.icon} />{/snippet}

<Avatar
	name={person?.username ?? ''}
	avatar={look?.avatar}
	picture={look?.picture}
	frame={look?.frame}
	flags={look?.flags}
	face={person?.icon && !look?.picture ? icon : undefined}
	testid="person-avatar"
/>
