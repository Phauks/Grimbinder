<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import {
		MAX_CHAT_NAME,
		MAX_CHAT_PEOPLE,
		type AccountChat
	} from '#lib/core/protocol/messages/messages-protocol.ts';
	import { nameOf } from './chat-view.ts';
	import { messages } from './messages.svelte.ts';
	import MessagesPanel from './MessagesPanel.svelte';
	import PickFriends from './PickFriends.svelte';

	/**
	 * New chat: one friend opens the chat with them, several start a new one, with a name if it
	 * gets one. With `to`, a chat with several people, asks more friends into that one or into a new
	 * one with the same people, whichever is chosen (Trevor picked it, 2026-12-27); a chat of two
	 * never opens to a third, so with one it is always a new chat.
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
	/** Whether friends come into this chat, with its earlier messages, or into a new one. */
	type Where = 'here' | 'new';
	let where = $state<Where | ''>('');
	const WHERE = {
		here: { label: 'messages.add.here', about: 'messages.add.here.about' },
		new: { label: 'messages.add.new', about: 'messages.add.new.about' }
	} as const;
	const other = $derived(to?.kind === 'pair' ? to.people[0] : undefined);
	const several = $derived(!!to && !other);
	const starts = $derived(!to || !!other || where === 'new');
	$effect(() => {
		if (!open) return;
		picked = [];
		name = '';
		where = '';
	});
	const without = $derived(to?.people.map((person) => person.id) ?? []);
	const room = $derived(MAX_CHAT_PEOPLE - 1 - without.length);

	async function confirm(): Promise<void> {
		if (!picked.length || busy || (several && !where)) return;
		busy = true;
		try {
			if (to && !starts) await messages.add(to.id, picked);
			else if (other) await messages.start([other.id, ...picked], name);
			else await messages.start(picked, name, to?.id);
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
		{#if other}
			<p class="about">{t('messages.add.pair', { name: nameOf(other) })}</p>
		{:else if to}
			<ChoiceGroup
				label={t('messages.add.where')}
				hideLabel
				layout="list"
				value={where}
				options={(['here', 'new'] as const).map((value) => ({
					value,
					label: t(WHERE[value].label)
				}))}
				onChange={(value) => (where = value)}
				testid="add-where"
			>
				{#snippet item({ value, label })}
					<span class="where"
						><span>{label}</span>{#if value}<span class="about">{t(WHERE[value].about)}</span
							>{/if}</span
					>
				{/snippet}
			</ChoiceGroup>
		{/if}
		{#if !to || other}
			<TextField
				label={t('messages.new.name')}
				bind:value={name}
				maxlength={MAX_CHAT_NAME}
				disabled={!other && picked.length < 2}
			/>
		{/if}
		<ModalActions
			confirmLabel={t(
				!to ? 'messages.new.start' : starts ? 'messages.add.start' : 'messages.add.confirm'
			)}
			disabled={!picked.length || busy || (several && !where)}
			onCancel={() => (open = false)}
			submit
		/>
	</form>
</MessagesPanel>

<style>
	.where {
		display: grid;
		gap: 0.15rem;
		padding-block: var(--space-2);
		line-height: calc(1.35 * var(--line-spacing));
		text-align: start;
	}
	.about {
		margin: 0;
		color: var(--on-surface-muted);
		font-size: 0.85rem;
		font-weight: var(--text-weight);
		text-wrap: pretty;
		white-space: normal;
	}
	.form {
		display: grid;
		gap: var(--space-3);
	}
</style>
