<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import {
		MAX_CHAT_NAME,
		MAX_CHAT_PEOPLE,
		type AccountChat
	} from '#lib/core/protocol/messages/messages-protocol.ts';
	import { messages } from './messages.svelte.ts';
	import MessagesPanel from './MessagesPanel.svelte';
	import PickFriends from './PickFriends.svelte';

	/**
	 * New chat: one friend opens the chat with them, several start a new one, with a name if it
	 * gets one. With `to`, asks more friends into that chat instead.
	 */
	interface Props {
		open: boolean;
		wide: boolean;
		to?: AccountChat;
	}
	let { open = $bindable(), wide, to }: Props = $props();

	let picked = $state<string[]>([]);
	let name = $state('');
	let busy = $state(false);
	$effect(() => {
		if (!open) return;
		picked = [];
		name = '';
	});
	const without = $derived(to?.people.map((person) => person.id) ?? []);
	const room = $derived(MAX_CHAT_PEOPLE - 1 - without.length);

	async function confirm(): Promise<void> {
		if (!picked.length || busy) return;
		busy = true;
		try {
			if (to) await messages.add(to.id, picked);
			else await messages.start(picked, name);
			open = false;
		} catch (e) {
			toast(t('messages.failed'), e instanceof Error ? e.message : String(e));
		} finally {
			busy = false;
		}
	}
</script>

<MessagesPanel bind:open {wide} title={t(to ? 'messages.add' : 'messages.new')}>
	<form
		class="form"
		onsubmit={(event) => {
			event.preventDefault();
			void confirm();
		}}
	>
		<PickFriends bind:picked {without} full={picked.length >= room} />
		{#if !to}
			<TextField
				label={t('messages.new.name')}
				bind:value={name}
				maxlength={MAX_CHAT_NAME}
				disabled={picked.length < 2}
			/>
		{/if}
		<ModalActions
			confirmLabel={t(to ? 'messages.add.confirm' : 'messages.new.start')}
			disabled={!picked.length || busy}
			onCancel={() => (open = false)}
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
