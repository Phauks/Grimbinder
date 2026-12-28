<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { account } from '#lib/features/account/account.svelte.ts';
	import SignInNeeded from '#lib/features/account/SignInNeeded.svelte';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ListAndPane from '#lib/ui/layout/ListAndPane.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import SharePanel from '#lib/ui/share/SharePanel.svelte';
	import GroupFormDialog from './GroupFormDialog.svelte';
	import EditRulesSheet from '#lib/features/join-rules/EditRulesSheet.svelte';
	import { reportDialog } from '#lib/features/reports/report-dialog.svelte.ts';
	import type { JoinRulesText } from '#lib/core/join-rules/join-rules.ts';
	import {
		DISCORD_BACK,
		DISCORD_FAILED,
		formatGroupCode,
		groupLink,
		normaliseGroupCode,
		type GroupMembersResponse
	} from '#lib/core/protocol/groups/groups-protocol.ts';
	import {
		chatAndChannel,
		groupChatId,
		threadRoot
	} from '#lib/core/protocol/messages/messages-protocol.ts';
	import { chatInHash } from '#lib/core/sync/message-push.ts';
	import { chatOf, placesIn } from '#lib/features/messages/chat-changes.ts';
	import { messages } from '#lib/features/messages/messages.svelte.ts';
	import OpenChat from '#lib/features/messages/OpenChat.svelte';
	import { channelName } from '#lib/features/messages/chat-view.ts';
	import ChannelPane from '#lib/features/voice-channels/ChannelPane.svelte';
	import ArrangeChannels from './ArrangeChannels.svelte';
	import GroupAbout from './GroupAbout.svelte';
	import { accountName, type GroupChoice } from './group-choice.ts';
	import GroupColumn from './GroupColumn.svelte';
	import GroupPane from './GroupPane.svelte';
	import { ABOUT, PLAY } from './group-places.ts';
	import GroupPlay from './GroupPlay.svelte';
	import { groups } from './groups.svelte.ts';

	/**
	 * One group's own screen (Trevor picked "The group's own screen", 2026-12-27; a page of its own
	 * since plan M119): its games and polls, its rules and people, and its channels under their
	 * headings, beside whichever is open where there is room, one at a time on a phone. Share holds
	 * its join code; Leave, and the owner's Delete, are in ⋯. An owner who leaves hands the group to
	 * the member in it longest (Trevor, 2026-12-22).
	 */
	let { code: param }: { code: string } = $props();
	const code = $derived(normaliseGroupCode(param));
	const group = $derived(groups.data?.find((g) => g.code === code && !g.pending));

	let people = $state<GroupMembersResponse>();
	let busy = $state(false);
	/** Leaving, deleting, or making a member the owner, waiting for its confirmation. */
	let choice = $state.raw<GroupChoice>({ kind: 'leave' });
	let confirmOpen = $state(false);
	let editingRules = $state(false);
	let renaming = $state(false);
	let sharing = $state(false);

	let wide = $state(false);
	let roomy = $state(false);
	let arranging = $state(false);
	/** What was opened: one of the group's two pages, or a channel or thread by its id. */
	let picked = $state<string>();
	/** The channel a thread was opened from, until the thread says so itself. */
	let from = $state<string>();
	const chat = $derived(
		code ? messages.chats?.find((one) => one.id === groupChatId(code)) : undefined
	);
	// Beside the column something is always open. A channel deleted while open leaves the first.
	const open = $derived.by(() => {
		if (!picked) return wide ? PLAY : undefined;
		const place = threadRoot(picked)
			? (chat?.threads?.find(({ id }) => id === picked)?.on ??
				messages.lines(picked)?.on ??
				from ??
				chat?.id)
			: picked;
		if (!place || place === PLAY || place === ABOUT || !messages.chats) return place;
		return chatOf(messages.chats, place) ? place : chat?.id;
	});
	/** The open thread: beside its channel, or in the channel's place where only two fit. */
	const thread = $derived(picked && threadRoot(picked) && !chat?.notJoined ? picked : undefined);
	const channel = $derived(chat?.channels?.find((one) => one.id === open));
	function openThread(id: string): void {
		from = open;
		picked = id;
	}
	const closeThread = () => (picked = open);
	/** The open one, when it is a voice channel. */
	const voice = $derived(channel?.voice ? channel : undefined);
	const waitingBut = (shown: string | undefined) =>
		(chat ? placesIn(chat) : []).reduce((n, { id, unread }) => n + (id === shown ? 0 : unread), 0);
	const back = $derived(
		wide
			? undefined
			: {
					waiting: waitingBut(open),
					onBack: () => (picked = undefined)
				}
	);

	/** A notification opens the page at a channel, and Discord at where it was connected. */
	function fromHash(): void {
		const { hash } = location;
		const place = chatInHash(hash);
		if (hash === DISCORD_BACK || hash === DISCORD_FAILED) picked = ABOUT;
		else if (code && place && chatAndChannel(place).chat === groupChatId(code)) {
			picked = place;
			from = undefined;
		} else return;
		// So that the next notification from the same channel opens it again. A failed try says so
		// itself, then clears it (discord-failed.ts).
		if (hash !== DISCORD_FAILED) history.replaceState(history.state, '', location.pathname);
	}

	onMount(() => {
		fromHash();
		void groups.load();
		void messages.load();
	});

	const owner = $derived(group?.owner === true);
	$effect(() => {
		// Asked again when Groups' counts change, so a new request shows when the app comes back.
		void group?.requests;
		void group?.members;
		if (!owner || !code) return;
		const asked = code;
		let current = true;
		groups
			.members(asked)
			.then((answer) => {
				if (current) people = answer;
			})
			.catch(() => {});
		return () => {
			current = false;
		};
	});

	async function change(task: () => Promise<void>): Promise<void> {
		busy = true;
		try {
			await task();
		} catch (e) {
			toast(t('friends.failed'), e instanceof Error ? e.message : String(e));
		} finally {
			busy = false;
		}
	}

	/** An owner's change to the members or requests: the counts on Groups follow. */
	function answer(task: () => Promise<GroupMembersResponse>): Promise<void> {
		return change(async () => {
			people = await task();
			await groups.load();
		});
	}

	/** The owner's rules for the group (core/join-rules); none when saved empty. */
	function saveRules(rules: JoinRulesText | null): void {
		if (!code) return;
		const asked = code;
		void change(async () => {
			await groups.setRules(asked, rules);
			editingRules = false;
		});
	}

	function ask(next: GroupChoice): void {
		choice = next;
		confirmOpen = true;
	}

	/** Leaving a group as its only member deletes it. */
	const deletes = $derived(
		choice.kind === 'delete' ||
			(choice.kind === 'leave' && owner && !!people && people.members.length < 2)
	);
	const confirmation = $derived.by(() => {
		const name = group?.name ?? '';
		if (choice.kind === 'owner') {
			return {
				title: t('groups.confirmOwner.title', { name: accountName(choice.person) }),
				text: t('groups.confirmOwner.text')
			};
		}
		if (choice.kind === 'handBack') {
			return {
				title: t('groups.confirmHandBack.title', { name }),
				text: t('groups.confirmHandBack.text')
			};
		}
		if (choice.kind === 'delete') {
			return {
				title: t('groups.confirmDelete.title', { name }),
				text: t('groups.confirmDelete.text')
			};
		}
		// The members come owner first, then the longest in it: the next one takes over.
		const next = people?.members[1];
		return {
			title: t('groups.confirmLeave.title', { name }),
			text: !owner
				? t('groups.confirmLeave.text')
				: next
					? t('groups.confirmLeave.owner', { name: accountName(next) })
					: t('groups.confirmLeave.last')
		};
	});

	async function confirmed(code: string): Promise<void> {
		if (choice.kind === 'handBack') {
			await groups.handBack(code);
			confirmOpen = false;
			// The account's plan follows.
			return account.refresh();
		}
		if (choice.kind === 'owner') await groups.handOver(code, choice.person.id);
		else await (choice.kind === 'delete' ? groups.delete(code) : groups.leave(code));
		confirmOpen = false;
		if (choice.kind !== 'owner') await goto(resolve('/groups'));
	}
</script>

<svelte:window onhashchange={fromHash} />

{#snippet beside()}
	{#if chat && thread}<OpenChat {chat} {thread} {wide} onClose={closeThread} />{/if}
{/snippet}

<Page
	title={t('groups.title')}
	fill={!!group}
	full={!!group}
	more={[
		{
			value: 'report',
			label: t('reports.content'),
			disabled: !group,
			onSelect: () =>
				reportDialog.show({
					kind: 'removal',
					title: t('reports.about.group', { name: group?.name ?? '' }),
					about: code ? { kind: 'group', id: code } : undefined
				})
		},
		{
			value: 'leave',
			label: t('groups.leave'),
			// An owner is told who takes over, so not before the members are in.
			disabled: !group || (owner && !people),
			onSelect: () => ask({ kind: 'leave' })
		},
		...(owner
			? [
					{
						value: 'rename',
						label: t('groups.rename'),
						onSelect: () => (renaming = true)
					},
					{
						value: 'delete',
						label: t('groups.delete'),
						divider: true,
						danger: true,
						onSelect: () => ask({ kind: 'delete' })
					}
				]
			: [])
	]}
>
	{#snippet actions()}
		<IconButton
			icon="share"
			label={t('groups.shareTitle')}
			disabled={!group}
			onclick={() => (sharing = true)}
		/>
	{/snippet}
	<ErrorBoundary area="friends">
		{#if group}
			<ListAndPane
				bind:wide
				bind:roomy
				open={!!open}
				testid="group"
				beside={thread && chat ? beside : undefined}
			>
				{#snippet list()}
					<GroupColumn
						{group}
						{chat}
						{open}
						{thread}
						onOpen={(place) => (picked = place)}
						onArrange={owner ? () => (arranging = true) : undefined}
					/>
				{/snippet}
				{#if open === PLAY}
					<GroupPane title={t('groups.play')} icon="resume" name={group.name} {back}>
						<GroupPlay {group} />
					</GroupPane>
				{:else if open === ABOUT}
					<GroupPane title={t('groups.about')} icon="info" name={group.name} {back}>
						<GroupAbout
							{group}
							{people}
							{busy}
							onAnswer={answer}
							onAsk={ask}
							onEditRules={() => (editingRules = true)}
						/>
					</GroupPane>
				{:else if voice && chat && group}
					<ChannelPane
						channel={voice.id}
						name={channelName(chat, voice)}
						group={group.name}
						{wide}
						{back}
					/>
				{:else if thread && chat && !roomy}
					<OpenChat
						{chat}
						{thread}
						{wide}
						back={{
							waiting: waitingBut(thread),
							onBack: closeThread,
							label: channel && t('messages.thread.back', { name: channelName(chat, channel) })
						}}
					/>
				{:else if open && chat}
					<OpenChat {chat} thread={open} {wide} {back} onThread={openThread} />
				{/if}
			</ListAndPane>
		{:else if account.status !== 'signed-in'}
			<SignInNeeded reason={t('groups.signedOut')} />
		{:else if groups.data}
			<NoneState text={t('groups.notIn')} testid="group-not-in" />
			<Button icon="groups" href={resolve('/groups')}>{t('groups.backToList')}</Button>
		{/if}
	</ErrorBoundary>
</Page>

<Dialog bind:open={sharing} title={t('groups.shareTitle')}>
	{#if group}
		<SharePanel
			url={groupLink(location.origin, group.code)}
			title={t('groups.share')}
			qrLabel={t('groups.qr')}
			pending={t('friends.loading')}
			code={{ label: t('groups.code'), value: formatGroupCode(group.code) }}
		/>
		<p class="from">{t(`groups.shareWarning.${owner ? 'owner' : 'member'}`)}</p>
	{/if}
</Dialog>

{#if group && owner}
	{#if chat}<ArrangeChannels bind:open={arranging} {wide} {chat} />{/if}
	<GroupFormDialog bind:open={renaming} mode="rename" group={group.code} initial={group.name} />
	<EditRulesSheet
		bind:open={editingRules}
		title={t('join-rules.groupTitle')}
		name={group.name}
		rules={group.rules}
		{busy}
		onSave={saveRules}
	/>
{/if}

{#if group}
	<ConfirmDialog
		bind:open={confirmOpen}
		danger={choice.kind !== 'owner'}
		title={confirmation.title}
		description={confirmation.text}
		disabled={busy}
		confirmPhrase={deletes ? group.name : undefined}
		onConfirm={() => void change(() => confirmed(group.code))}
	/>
{/if}

<style>
	.from {
		margin: 0;
		color: var(--on-surface-muted);
		font-size: 0.85rem;
	}
</style>
