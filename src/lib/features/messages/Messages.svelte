<script lang="ts">
	import { account } from '#lib/features/account/account.svelte.ts';
	import ChatList from '#lib/features/voice/chat/ChatList.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { conversationOf, nameOf } from './chat-view.ts';
	import ListAndPane from '#lib/ui/layout/ListAndPane.svelte';
	import { messages } from './messages.svelte.ts';
	import NewChat from './NewChat.svelte';
	import OpenChat from './OpenChat.svelte';

	/**
	 * The account's chats in the game chat's own screens (ChatList, ChatThread): the list beside
	 * the open chat where there is room, one at a time on a phone (Trevor picked it, 2026-12-22).
	 * A group's are on the group's own page (he picked that on 2026-12-27).
	 */
	let { composing = $bindable() }: { composing: boolean } = $props();

	let wide = $state(false);
	const me = $derived(account.user?.id);
	const chats = $derived((messages.chats ?? []).filter((chat) => chat.kind !== 'group'));
	// Beside the list there is always a chat: the newest, until another is opened.
	const picked = $derived(chats.find((chat) => chat.id === messages.shown));
	const current = $derived(picked ?? (wide ? chats[0] : undefined));

	const conversations = $derived(chats.map((chat) => conversationOf(chat, me)));
	const names = $derived(
		Object.fromEntries(
			chats
				.flatMap((chat) => [...chat.people, ...(chat.lastFrom ? [chat.lastFrom] : [])])
				.map((person) => [person.id, nameOf(person)])
		)
	);
	const back = $derived(
		wide
			? undefined
			: {
					waiting: conversations.reduce(
						(n, { id, unread }) => n + (id === current?.id ? 0 : unread),
						0
					),
					onBack: () => messages.show(undefined)
				}
	);
</script>

<ListAndPane bind:wide open={!!current} testid="messages">
	{#snippet list()}
		{#if messages.chats}
			<ChatList
				chats={conversations}
				{names}
				pictures={{}}
				you={me}
				current={current?.id}
				onOpen={(id) => messages.show(id)}
			/>
		{:else}
			<p class="loading">{messages.error || t('friends.loading')}</p>
		{/if}
	{/snippet}
	{#if current}<OpenChat chat={current} thread={current.id} {wide} {back} />{/if}
</ListAndPane>

<NewChat bind:open={composing} {wide} />

<style>
	.loading {
		margin: 0;
		padding: var(--space-3);
		color: var(--on-surface-muted);
	}
</style>
