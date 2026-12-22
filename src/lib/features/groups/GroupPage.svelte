<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { account } from '#lib/features/account/account.svelte.ts';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import FriendRows from '#lib/features/friends/FriendRows.svelte';
	import type { FriendAccount } from '#lib/features/friends/friends-protocol.ts';
	import { roomJoinPath } from '#lib/features/room/join-link.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import SharePanel from '#lib/ui/share/SharePanel.svelte';
	import ComingUp from '#lib/features/schedule/ComingUp.svelte';
	import GroupNotifyToggle from './GroupNotifyToggle.svelte';
	import EditRulesSheet from '#lib/features/join-rules/EditRulesSheet.svelte';
	import JoinRulesView from '#lib/features/join-rules/JoinRulesView.svelte';
	import { reportDialog } from '#lib/features/reports/report-dialog.svelte.ts';
	import type { JoinRulesText } from '#lib/core/join-rules/join-rules.ts';
	import {
		formatGroupCode,
		groupLink,
		normaliseGroupCode,
		type GroupGame,
		type GroupMembersResponse
	} from './groups-protocol.ts';
	import { groups } from './groups.svelte.ts';

	/**
	 * One group's own page (plan M119; Trevor picked it, 2026-12-18): the games its Storytellers
	 * show in it now, each with Join (being in the group is all it takes), this member's
	 * notifications of new games, and for its owner the requests to join, each with Approve and
	 * Decline, and the members, each with Remove. Share holds its join code; Leave, or the owner's
	 * Delete, is in ⋯.
	 */
	let { code: param }: { code: string } = $props();
	const code = $derived(normaliseGroupCode(param));
	const group = $derived(groups.data?.find((g) => g.code === code && !g.pending));

	let people = $state<GroupMembersResponse>();
	let busy = $state(false);
	let confirmOpen = $state(false);
	let editingRules = $state(false);
	let sharing = $state(false);

	onMount(() => void groups.load());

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
	function answer(task: () => Promise<GroupMembersResponse>): void {
		void change(async () => {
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

	const nameOf = (other: FriendAccount) => other.username ?? t('friends.noUsername');
	const ownerId = $derived(people?.members[0]?.id);
</script>

{#snippet gameLabel(game: GroupGame)}
	<span class="title">{game.title || t('friends.invites')}</span>
	<span class="from">{t('groups.storyteller', { name: nameOf(game.storyteller) })}</span>
{/snippet}

{#snippet gameActions(game: GroupGame)}
	<Button variant="accent" href={roomJoinPath(game.room)}>{t('friends.invites.join')}</Button>
{/snippet}

{#snippet personLabel(person: FriendAccount)}{nameOf(person)}{/snippet}

{#snippet requestActions(person: FriendAccount)}
	{#if code}
		{@const asked = code}
		<Button
			variant="accent"
			disabled={busy}
			onclick={() => answer(() => groups.answer(asked, person.id, true))}
			>{t('groups.approve')}</Button
		>
		<Button
			variant="quiet"
			disabled={busy}
			onclick={() => answer(() => groups.answer(asked, person.id, false))}
			>{t('groups.decline')}</Button
		>
	{/if}
{/snippet}

{#snippet memberActions(person: FriendAccount)}
	{#if code && person.id !== ownerId}
		{@const asked = code}
		<DeleteButton
			label={t('groups.remove', { name: nameOf(person) })}
			disabled={busy}
			onclick={() => answer(() => groups.remove(asked, person.id))}
		/>
	{/if}
{/snippet}

<Page
	title={group?.name ?? t('groups.title')}
	more={[
		{
			value: 'report',
			label: t('reports.content'),
			disabled: !group,
			onSelect: () =>
				reportDialog.show({
					kind: 'removal',
					title: t('reports.about.group', { name: group?.name ?? '' })
				})
		},
		{
			value: 'leave',
			label: t(owner ? 'groups.delete' : 'groups.leave'),
			disabled: !group,
			onSelect: () => (confirmOpen = true)
		}
	]}
>
	{#snippet subtitle()}
		{#if group}<span class="from">{t('groups.members', { count: group.members })}</span>{/if}
	{/snippet}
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
			<PageSection title={t('groups.games')}>
				<FriendRows
					items={group.games}
					key={(game) => game.room}
					testid="group-games"
					icon={(game) => game.storyteller.icon}
					label={gameLabel}
					actions={gameActions}
				/>
				<GroupNotifyToggle {group} />
			</PageSection>
			<!-- Games scheduled ahead in this group (plan M117), under Games now. -->
			<ComingUp list={{ group: group.code }} level={2} />
			<!-- What members accepted to join, and what the next asker reads (Trevor, 2026-12-18). -->
			<PageSection title={t('join-rules.title')} collapsible storageKey="groups.rules">
				{#snippet aside()}
					{#if owner}
						<IconButton
							icon="edit"
							label={t('join-rules.edit')}
							onclick={() => (editingRules = true)}
						/>
					{/if}
				{/snippet}
				{#if group.rules}<JoinRulesView rules={group.rules} updated />{:else}<NoneState
						testid="group-rules-none"
					/>{/if}
			</PageSection>
			{#if owner}
				<PageSection title={t('groups.requestsTitle')}>
					{#if people}
						<FriendRows
							items={people.requests}
							key={(person) => person.id}
							testid="group-requests"
							icon={(person) => person.icon}
							label={personLabel}
							actions={requestActions}
						/>
					{:else}
						<p class="from">{t('friends.loading')}</p>
					{/if}
				</PageSection>
				<PageSection title={t('groups.membersTitle')}>
					{#if people}
						<FriendRows
							items={people.members}
							key={(person) => person.id}
							testid="group-members"
							icon={(person) => person.icon}
							label={personLabel}
							actions={memberActions}
						/>
					{:else}
						<p class="from">{t('friends.loading')}</p>
					{/if}
				</PageSection>
			{/if}
		{:else if groups.data || account.status !== 'signed-in'}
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
	{/if}
</Dialog>

{#if group && owner}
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
	{@const { name } = group}
	<ConfirmDialog
		bind:open={confirmOpen}
		danger
		title={t(owner ? 'groups.confirmDelete.title' : 'groups.confirmLeave.title', { name })}
		description={t(owner ? 'groups.confirmDelete.text' : 'groups.confirmLeave.text')}
		disabled={busy}
		onConfirm={() =>
			void change(async () => {
				await groups.leave(group.code);
				confirmOpen = false;
				await goto(resolve('/groups'));
			})}
	/>
{/if}

<style>
	.title {
		display: block;
	}
	.from {
		display: block;
		margin: 0;
		color: var(--on-surface-muted);
		font-size: 0.85rem;
	}
</style>
