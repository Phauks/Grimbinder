<script lang="ts">
	import type { Snippet } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { profileHref } from './friend-links.ts';
	import type { FriendAccount } from './friends-protocol.ts';

	/**
	 * Who a row is about, as FriendRows' label: their username, which opens their profile (the
	 * whole label is the tap target), over one muted line, such as "Wants to be friends".
	 */
	let { other, line }: { other: FriendAccount; line?: Snippet } = $props();
</script>

<span class="who">
	{#if other.username}
		<a href={profileHref(other.username)}>{other.username}</a>
	{:else}
		<span>{t('friends.noUsername')}</span>
	{/if}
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
	.line {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 var(--space-2);
		color: var(--on-surface-muted);
		font-weight: var(--text-weight);
		font-size: 0.85rem;
	}
</style>
