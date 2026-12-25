<script lang="ts">
	import { reportDialog } from '#lib/features/reports/report-dialog.svelte.ts';
	import { CHANNEL_NAME_LINE } from '#lib/core/protocol/reports/reports-protocol.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import { channelName } from './chat-view.ts';
	import {
		MAX_CHANNELS,
		type AccountChat,
		type ChatChannel
	} from '#lib/core/protocol/messages/messages-protocol.ts';
	import { messages } from './messages.svelte.ts';

	/**
	 * A group's channels in its chat's details: everyone mutes them for themselves and may report a
	 * name; the owner adds, renames and deletes them. The first one stays, as the chat itself.
	 */
	interface Props {
		chat: AccountChat;
		channels: readonly ChatChannel[];
		busy: boolean;
		run: (task: () => Promise<void>) => Promise<void>;
		/** Asks for a channel's new name, or a new channel's. */
		onName: (channel?: ChatChannel) => void;
		/** The details close: the report opens over the chat. */
		onReport: () => void;
	}
	let { chat, channels, busy, run, onName, onReport }: Props = $props();

	let deleting = $state<ChatChannel>();
	let confirmDelete = $state(false);

	function report(channel: ChatChannel): void {
		onReport();
		reportDialog.show({
			kind: 'removal',
			title: t('reports.about.channel', { name: chat.name }),
			body: t('reports.about.channelText', { text: channel.name }),
			message: { chat: channel.id, line: CHANNEL_NAME_LINE }
		});
	}
</script>

<h3>{t('messages.channels')}</h3>
<ul data-testid="chat-channels">
	{#each channels as channel (channel.id)}
		{@const name = channelName(chat, channel)}
		<li>
			<span class="mark"><Icon name="asksNumber" /></span>
			<span class="name">{name}</span>
			{#if !chat.notJoined}
				<IconButton
					icon={channel.muted ? 'soundOff' : 'sound'}
					label={t(channel.muted ? 'messages.channel.unmute' : 'messages.channel.mute', { name })}
					disabled={busy}
					onclick={() => void run(() => messages.mute(channel.id, !channel.muted))}
				/>
			{/if}
			{#if chat.owner}
				<IconButton
					icon="edit"
					label={t('messages.channel.rename', { name })}
					disabled={busy}
					onclick={() => onName(channel)}
				/>
				<DeleteButton
					label={t('messages.channel.delete', { name })}
					disabled={busy || channel.id === chat.id}
					onclick={() => {
						deleting = channel;
						confirmDelete = true;
					}}
				/>
			{:else}
				<IconButton
					icon="flag"
					label={t('messages.channel.report', { name })}
					disabled={!channel.name}
					onclick={() => report(channel)}
				/>
			{/if}
		</li>
	{/each}
</ul>
{#if chat.owner}
	<Button
		icon="add"
		align="start"
		disabled={busy || channels.length >= MAX_CHANNELS}
		onclick={() => onName()}>{t('messages.channel.add')}</Button
	>
{/if}

<ConfirmDialog
	bind:open={confirmDelete}
	danger
	title={t('messages.channel.delete.title', { name: deleting ? channelName(chat, deleting) : '' })}
	description={t('messages.channel.delete.text')}
	onConfirm={() => {
		const channel = deleting;
		if (channel) void run(() => messages.deleteChannel(channel.id));
	}}
/>

<style>
	h3 {
		margin: 0;
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		border-block-end: 1px solid var(--border);
	}
	.mark {
		display: inline-flex;
		color: var(--on-surface-muted);
	}
	.name {
		flex: 1;
		min-inline-size: 0;
		overflow-wrap: anywhere;
		font-weight: 600;
	}
</style>
