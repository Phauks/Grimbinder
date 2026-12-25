<script lang="ts">
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import FriendRows from '#lib/features/friends/FriendRows.svelte';
	import type { FriendAccount } from '#lib/core/protocol/friends/friends-protocol.ts';
	import { friends } from '#lib/features/friends/friends.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import SearchField from '#lib/ui/primitives/SearchField.svelte';
	import TickButton from '#lib/ui/primitives/TickButton.svelte';
	import { nameOf } from './chat-view.ts';

	/** Ticks friends by name, for a new chat and for adding people to one. */
	interface Props {
		picked: string[];
		/** Already in the chat: not offered. */
		without?: readonly string[];
		/** No more may be ticked. */
		full: boolean;
	}
	let { picked = $bindable(), without = [], full }: Props = $props();

	let query = $state('');
	const offered = $derived(
		friends.data?.friends
			.filter((friend) => !without.includes(friend.id))
			.filter((friend) => nameOf(friend).toLowerCase().includes(query.trim().toLowerCase()))
			.sort((a, b) => nameOf(a).localeCompare(nameOf(b)))
	);
	function tick(id: string, on: boolean): void {
		picked = on ? [...picked, id] : picked.filter((other) => other !== id);
	}
</script>

{#snippet label(friend: FriendAccount)}{nameOf(friend)}{/snippet}
{#snippet actions(friend: FriendAccount)}
	{@const checked = picked.includes(friend.id)}
	<TickButton
		label={t('messages.new.with', { name: nameOf(friend) })}
		{checked}
		disabled={full && !checked}
		onChange={(on) => tick(friend.id, on)}
	/>
{/snippet}

<SearchField
	label={t('messages.new.find')}
	placeholder={t('messages.new.find')}
	bind:value={query}
/>
<div class="friends" {@attach moreGlow}>
	<FriendRows
		items={offered}
		problem={friends.error}
		key={(friend) => friend.id}
		testid="pick-friends"
		none={{ icon: 'friends', text: t('none.friends') }}
		person={(friend) => friend}
		{label}
		{actions}
	/>
</div>

<style>
	/* One height however many match, so the buttons under it stay put. */
	.friends {
		block-size: 40dvh;
		overflow: auto;
	}
</style>
