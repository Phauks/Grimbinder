<script lang="ts">
	import { account } from '#lib/features/account/account.svelte.ts';
	import { messagePush } from '#lib/features/friends/invite-push.svelte.ts';
	import PushToggle from '#lib/features/friends/PushToggle.svelte';
	import FriendRows from '#lib/features/friends/FriendRows.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { reportDialog } from '#lib/features/reports/report-dialog.svelte.ts';
	import { CHANNEL_NAME_LINE, headingLine } from '#lib/core/protocol/reports/reports-protocol.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { channelName, chatTitle, headingName, nameOf } from './chat-view.ts';
	import {
		groupOfChat,
		MAX_CHAT_PEOPLE,
		type AccountChat,
		type ChatChannel,
		type ChatPerson
	} from '#lib/core/protocol/messages/messages-protocol.ts';
	import { messages } from './messages.svelte.ts';
	import MessagesPanel from './MessagesPanel.svelte';

	/**
	 * Chat details: who is in it, how long its messages stay, and what this account may change:
	 * be notified of new messages, name a chat with several people, add friends, leave, mute the
	 * channel of a group that is open, or as its owner turn its chat off (its channels are arranged
	 * on its page: features/groups/ArrangeChannels.svelte).
	 */
	interface Props {
		open: boolean;
		wide: boolean;
		chat: AccountChat;
		/** The channel that is open, in a group's chat. */
		channel?: ChatChannel;
		busy: boolean;
		onAdd: () => void;
		onLeave: () => void;
		onSwitch: (off: boolean) => Promise<void>;
		run: (task: () => Promise<void>) => Promise<void>;
		/** Asks for the chat's new name. */
		onName: () => void;
	}
	let {
		open = $bindable(),
		wide,
		chat,
		channel,
		busy,
		onAdd,
		onLeave,
		onSwitch,
		run,
		onName
	}: Props = $props();

	const group = $derived(groupOfChat(chat.id));
	const you = $derived<ChatPerson | undefined>(account.user);
	const people = $derived(you ? [you, ...chat.people] : chat.people);

	const heading = $derived(chat.headings?.find(({ id }) => id === channel?.heading));

	/** A name the group's owner gave, reported to the admins. */
	function reportGroupName(
		kind: 'channel' | 'heading',
		name: string,
		chatId: string,
		line: string
	) {
		open = false;
		reportDialog.show({
			kind: 'removal',
			title: t(`reports.about.${kind}`, { name: chat.name }),
			body: t(`reports.about.${kind}Text`, { text: name }),
			message: { chat: chatId, line }
		});
	}

	function reportName(): void {
		open = false;
		reportDialog.show({
			kind: 'removal',
			title: t('reports.about.chatName'),
			body: t('reports.about.chatNameText', { text: chat.name }),
			message: { chat: chat.id, line: CHANNEL_NAME_LINE }
		});
	}
</script>

{#snippet label(person: ChatPerson)}
	{person.id === you?.id ? t('messages.you', { name: nameOf(person) }) : nameOf(person)}
	{#if chat.waiting?.includes(person.id)}<span class="muted">{t('messages.waiting')}</span>{/if}
{/snippet}

<MessagesPanel bind:open {wide} title={chatTitle(chat)}>
	<div class="details" data-testid="chat-details">
		{#if !chat.notJoined}
			<PushToggle
				label={t('messages.notify')}
				push={messagePush}
				chosen={!!chat.notify}
				save={(on) => messages.notify(chat.id, on)}
				wanted={() => !!messages.chats?.some((other) => other.notify)}
			/>
		{/if}
		{#if group}
			{#if chat.owner}
				<Toggle
					label={t('messages.groupOn')}
					checked={chat.closed !== 'off'}
					onChange={(on) => onSwitch(!on)}
				/>
			{/if}
			{#if channel && !chat.notJoined}
				{@const name = channelName(chat, channel)}
				<Toggle
					label={t('messages.channel.mute', { name })}
					checked={!!channel.muted}
					disabled={busy}
					onChange={(on) => run(() => messages.mute(channel.id, on))}
				/>
				{#if !chat.owner}
					<Button
						icon="flag"
						align="start"
						disabled={!channel.name}
						onclick={() => reportGroupName('channel', channel.name, channel.id, CHANNEL_NAME_LINE)}
						>{t('messages.channel.report', { name })}</Button
					>
					{#if heading}
						<Button
							icon="flag"
							align="start"
							disabled={!heading.name}
							onclick={() =>
								reportGroupName('heading', heading.name, chat.id, headingLine(heading.id))}
							>{t('messages.heading.report', { name: headingName(heading) })}</Button
						>
					{/if}
				{/if}
			{/if}
		{:else}
			{#if chat.kind === 'several'}
				<h3>{t('messages.name')}</h3>
				<div class="named" data-testid="chat-name">
					<span class="name">
						{#if chat.name}{chat.name}{:else}<NoneState inline />{/if}
					</span>
					<IconButton
						icon="edit"
						label={t('messages.name.change')}
						disabled={busy}
						onclick={onName}
					/>
					<IconButton
						icon="flag"
						label={t('messages.name.report')}
						disabled={!chat.name}
						onclick={reportName}
					/>
				</div>
			{/if}
			<h3>{t('messages.people')}</h3>
			<FriendRows
				items={people}
				key={(person) => person.id}
				testid="chat-people"
				none={{ icon: 'friends', text: t('none.people') }}
				person={(person) => person}
				{label}
			/>
			<Button
				icon="add"
				align="start"
				disabled={busy || people.length >= MAX_CHAT_PEOPLE || chat.closed === 'not-friends'}
				onclick={onAdd}>{t('messages.add')}</Button
			>
		{/if}
		{#if chat.kind !== 'pair' && !chat.notJoined}
			<Button icon="signOut" align="start" disabled={busy} onclick={onLeave}
				>{t('messages.leave')}</Button
			>
		{/if}
		<p class="muted">
			{t('messages.kept')}
			{#if group}{t('messages.groupHistory')}{/if}
			{#if chat.kind === 'several'}{t('messages.later')}{/if}
		</p>
	</div>
</MessagesPanel>

<style>
	.details {
		display: grid;
		gap: var(--space-3);
	}
	h3 {
		margin: 0;
	}
	.named {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		border-block-end: 1px solid var(--border);
	}
	.name {
		flex: 1;
		min-inline-size: 0;
		overflow-wrap: anywhere;
		font-weight: 600;
	}
	.muted {
		display: block;
		margin: 0;
		color: var(--on-surface-muted);
		font-size: 0.85rem;
		font-weight: var(--text-weight);
	}
</style>
