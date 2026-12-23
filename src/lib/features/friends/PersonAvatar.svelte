<script lang="ts">
	import ProfileIcon from '#lib/features/account/ProfileIcon.svelte';
	import Avatar from '#lib/ui/seating/Avatar.svelte';
	import type { RowPerson } from './friends-protocol.ts';
	import { friends } from './friends.svelte.ts';

	/**
	 * Another account in a row: a friend's own picture in their laurel (Trevor, 2026-12-22),
	 * else the profile icon they chose, else their initials. Someone who isn't a friend shows
	 * only the last two, and nobody (a game with no host yet) a figure.
	 */
	let { person }: { person: RowPerson | null } = $props();
	const look = $derived(person?.id ? friends.look(person.id) : undefined);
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
