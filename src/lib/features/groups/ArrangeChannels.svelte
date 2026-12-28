<script lang="ts">
	import { tick } from 'svelte';
	import {
		layoutOf,
		moveChannel,
		moveHeading,
		sameLayout,
		type LayoutSection
	} from '#lib/core/protocol/messages/group-layout.ts';
	import {
		MAX_CHANNELS,
		MAX_HEADINGS,
		MAX_VOICE_CHANNELS,
		type AccountChat,
		type ChatChannel,
		type ChatHeading
	} from '#lib/core/protocol/messages/messages-protocol.ts';
	import { channelName, headingName } from '#lib/features/messages/chat-view.ts';
	import { messages } from '#lib/features/messages/messages.svelte.ts';
	import MessagesPanel from '#lib/features/messages/MessagesPanel.svelte';
	import NamePanel from '#lib/features/messages/NamePanel.svelte';
	import { channelNaming, headingNaming, type Naming } from '#lib/features/messages/naming.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Menu from '#lib/ui/primitives/Menu.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';

	/**
	 * Where a group's owner adds, names, orders and deletes its channels and the headings they are
	 * under. Each move shows at once and is kept as it is made. The first channel stays, as the
	 * group's chat itself.
	 */
	interface Props {
		open: boolean;
		wide: boolean;
		chat: AccountChat;
	}
	let { open = $bindable(), wide, chat }: Props = $props();

	const channels = $derived(chat.channels ?? []);
	const headings = $derived(chat.headings ?? []);
	const voices = $derived(channels.filter((channel) => channel.voice).length);

	/** The order after moves the server hasn't answered yet. */
	let moved = $state.raw<LayoutSection[]>();
	const layout = $derived(moved ?? layoutOf(channels, headings));
	/** Moves go one after the other, so the last one made is the one that stays. */
	let sent = Promise.resolve();

	interface Row {
		key: string;
		name: string;
		channel?: ChatChannel;
		heading?: ChatHeading;
		up: LayoutSection[];
		down: LayoutSection[];
	}
	// One flat list: a row moved to another heading stays the same row, and keeps the focus.
	const rows = $derived(
		layout.flatMap(({ heading: id, channels: ids }): Row[] => {
			const heading = headings.find((one) => one.id === id);
			return [
				...(heading
					? [
							{
								key: `h${heading.id}`,
								name: headingName(heading),
								heading,
								up: moveHeading(layout, heading.id, -1),
								down: moveHeading(layout, heading.id, 1)
							}
						]
					: []),
				...ids.flatMap((channelId) => {
					const channel = channels.find((one) => one.id === channelId);
					if (!channel) return [];
					return {
						key: channel.id,
						name: channelName(chat, channel),
						channel,
						up: moveChannel(layout, channel.id, -1),
						down: moveChannel(layout, channel.id, 1)
					};
				})
			];
		})
	);

	let busy = $state(false);
	let naming = $state.raw<Naming>();
	let namingOpen = $state(false);
	let deleting = $state.raw<Row>();
	let confirmDelete = $state(false);

	const failed = (e: unknown) =>
		toast(t('messages.failed'), e instanceof Error ? e.message : String(e));

	async function run(task: () => Promise<void>): Promise<void> {
		busy = true;
		try {
			await sent;
			await task();
		} catch (e) {
			failed(e);
		} finally {
			busy = false;
		}
	}

	async function move(next: LayoutSection[], event: MouseEvent): Promise<void> {
		const button = event.currentTarget as HTMLElement;
		moved = next;
		const { id } = chat;
		sent = sent
			.then(() => messages.arrange(id, next))
			.catch(failed)
			.then(() => {
				if (moved === next) moved = undefined;
			});
		// A row that changes its place in the page lets go of the focus.
		await tick();
		button.focus();
	}

	function name(what: Naming): void {
		naming = what;
		open = false;
		namingOpen = true;
	}
</script>

<MessagesPanel bind:open {wide} title={t('groups.arrange')}>
	<div class="arrange">
		<ul data-testid="arrange-channels">
			{#each rows as row (row.key)}
				{@const { heading, channel } = row}
				<li class:heading>
					{#if channel}<span class="mark"
							><Icon name={channel.voice ? 'sound' : 'asksNumber'} /></span
						>{/if}
					<span class="name">{row.name}</span>
					<IconButton
						icon="moveUp"
						label={t('groups.moveUp', { name: row.name })}
						disabled={busy || sameLayout(row.up, layout)}
						onclick={(event) => void move(row.up, event)}
					/>
					<IconButton
						icon="moveDown"
						label={t('groups.moveDown', { name: row.name })}
						disabled={busy || sameLayout(row.down, layout)}
						onclick={(event) => void move(row.down, event)}
					/>
					<Menu
						label={t('friends.actionsFor', { name: row.name })}
						items={[
							{
								value: 'rename',
								label: t('messages.channel.rename', { name: row.name }),
								icon: 'edit',
								disabled: busy,
								onSelect: () =>
									name(heading ? headingNaming(chat, heading) : channelNaming(chat, channel))
							},
							{
								value: 'delete',
								label: t('messages.channel.delete', { name: row.name }),
								icon: 'remove',
								disabled: busy || channel?.id === chat.id,
								onSelect: () => {
									deleting = row;
									confirmDelete = true;
								}
							}
						]}
					/>
				</li>
			{/each}
		</ul>
		<div class="add">
			<Button
				icon="add"
				disabled={busy || channels.length - voices >= MAX_CHANNELS}
				onclick={() => name(channelNaming(chat, undefined))}>{t('messages.channel.add')}</Button
			>
			<Button
				icon="add"
				disabled={busy || voices >= MAX_VOICE_CHANNELS}
				onclick={() => name(channelNaming(chat, undefined, true))}
				>{t('messages.channel.addVoice')}</Button
			>
			<Button
				icon="add"
				disabled={busy || headings.length >= MAX_HEADINGS}
				onclick={() => name(headingNaming(chat, undefined))}>{t('messages.heading.add')}</Button
			>
		</div>
	</div>
</MessagesPanel>

{#if naming}
	<NamePanel bind:open={namingOpen} {wide} {naming} {busy} {run} onClose={() => (open = true)} />
{/if}

<ConfirmDialog
	bind:open={confirmDelete}
	danger
	title={t('messages.channel.delete.title', { name: deleting?.name ?? '' })}
	description={t(
		deleting?.heading
			? 'messages.heading.delete.text'
			: deleting?.channel?.voice
				? 'messages.channel.delete.voice'
				: 'messages.channel.delete.text'
	)}
	onConfirm={() => {
		const { heading, channel } = deleting ?? {};
		if (heading) void run(() => messages.deleteHeading(chat.id, heading.id));
		else if (channel) void run(() => messages.deleteChannel(channel.id));
	}}
/>

<style>
	.arrange {
		display: grid;
		gap: var(--space-3);
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li {
		display: flex;
		align-items: center;
		border-block-end: 1px solid var(--border);
	}
	.mark {
		display: inline-flex;
		margin-inline-end: var(--space-2);
		color: var(--on-surface-muted);
	}
	.name {
		flex: 1;
		min-inline-size: 0;
		overflow-wrap: anywhere;
	}
	.heading .name {
		font-weight: 600;
	}
	.add {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
</style>
