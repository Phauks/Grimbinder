<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { channelName } from './chat-view.ts';
	import {
		MAX_CHANNEL_NAME,
		type AccountChat,
		type ChatChannel
	} from '#lib/core/protocol/messages/messages-protocol.ts';
	import { messages } from './messages.svelte.ts';
	import MessagesPanel from './MessagesPanel.svelte';

	/** A group's owner names a new channel, or `channel` anew. */
	interface Props {
		open: boolean;
		wide: boolean;
		chat: AccountChat;
		channel?: ChatChannel;
		busy: boolean;
		/** Runs it, and says so when it is refused, such as for a name that is taken. */
		run: (task: () => Promise<void>) => Promise<void>;
		/** Named, or not after all: back to the details it was opened from. */
		onClose: () => void;
	}
	let { open = $bindable(), wide, chat, channel, busy, run, onClose }: Props = $props();

	let name = $state('');
	$effect(() => {
		if (open) name = channel?.name ?? '';
	});
	function close(): void {
		open = false;
		onClose();
	}
</script>

<MessagesPanel
	bind:open
	{wide}
	title={channel
		? t('messages.channel.rename', { name: channelName(chat, channel) })
		: t('messages.channel.add')}
>
	<form
		class="form"
		onsubmit={(event) => {
			event.preventDefault();
			void run(async () => {
				if (channel) await messages.renameChannel(channel.id, name);
				else await messages.addChannel(chat.id, name);
				close();
			});
		}}
	>
		<TextField label={t('messages.channel.name')} bind:value={name} maxlength={MAX_CHANNEL_NAME} />
		<ModalActions
			confirmLabel={channel ? undefined : t('messages.add.confirm')}
			disabled={busy || !name.trim()}
			onCancel={close}
			submit
		/>
	</form>
</MessagesPanel>

<style>
	.form {
		display: grid;
		gap: var(--space-3);
	}
</style>
