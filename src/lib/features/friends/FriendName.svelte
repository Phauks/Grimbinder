<script lang="ts">
	import type { Snippet } from 'svelte';
	import NameFlags from '#lib/ui/flags/NameFlags.svelte';
	import PlanMarkPill from '#lib/ui/seating/PlanMarkPill.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { profileHref } from './friend-links.ts';
	import type { FriendAccount } from '#lib/core/protocol/friends/friends-protocol.ts';
	import { friends } from './friends.svelte.ts';

	/**
	 * Who a row is about, as FriendRows' label: their username, which opens their profile (the
	 * whole label is the tap target), a friend's flags and pronouns beside it, over one muted line, such as "Wants to be friends".
	 */
	let { other, line }: { other: FriendAccount; line?: Snippet } = $props();
	const look = $derived(friends.look(other.id));
	const pronouns = $derived(look?.pronouns);
</script>

<span class="who">
	<span class="name">
		{#if other.username}
			<a href={profileHref(other.username)}>{other.username}</a>
		{:else}
			<span>{t('friends.noUsername')}</span>
		{/if}
		<NameFlags flags={look?.flags} />
		<PlanMarkPill mark={look?.mark} />
		{#if pronouns}<span class="muted" data-testid="friend-pronouns">{pronouns}</span>{/if}
	</span>
	{#if line}<span class="line">{@render line()}</span>{/if}
</span>

<style>
	.who {
		position: relative;
		display: grid;
		align-content: center;
		min-height: var(--tap-target);
		line-height: calc(1.3 * var(--line-spacing));
	}
	a {
		display: inline;
		min-height: 0;
		color: inherit;
		text-decoration: none;
	}
	a::after {
		position: absolute;
		inset: 0;
		content: '';
	}
	.name,
	.line {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0 var(--space-2);
	}
	.line {
		align-items: center;
	}
	.muted,
	.line {
		color: var(--on-surface-muted);
		font-weight: var(--text-weight);
		font-size: 0.85rem;
	}
</style>
