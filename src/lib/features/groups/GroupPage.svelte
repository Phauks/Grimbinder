<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { account } from '#lib/features/account/account.svelte.ts';
	import SignInNeeded from '#lib/features/account/SignInNeeded.svelte';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import FriendRows from '#lib/features/friends/FriendRows.svelte';
	import type { FriendAccount } from '#lib/core/protocol/friends/friends-protocol.ts';
	import { roomJoinPath } from '#lib/features/room/join-link.ts';
	import { givenWords } from '#lib/features/admin/act-words.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import Menu from '#lib/ui/primitives/Menu.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import SharePanel from '#lib/ui/share/SharePanel.svelte';
	import ComingUp from '#lib/features/schedule/ComingUp.svelte';
	import GroupDiscord from './GroupDiscord.svelte';
	import GroupFormDialog from './GroupFormDialog.svelte';
	import GroupPolls from './GroupPolls.svelte';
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
	} from '#lib/core/protocol/groups/groups-protocol.ts';
	import { groups } from './groups.svelte.ts';

	/**
	 * One group's own page (plan M119; Trevor picked it, 2026-12-18): the games its Storytellers
	 * show in it now, each with Join (being in the group is all it takes), this member's
	 * notifications of new games, and for its owner the requests to join, each with Approve and
	 * Decline, and the members, each with Make owner and Remove. Share holds its join code; Leave,
	 * and the owner's Delete, are in ⋯. An owner who leaves hands the group to the member in it
	 * longest (Trevor, 2026-12-22).
	 */
	let { code: param }: { code: string } = $props();
	const code = $derived(normaliseGroupCode(param));
	const group = $derived(groups.data?.find((g) => g.code === code && !g.pending));

	let people = $state<GroupMembersResponse>();
	let busy = $state(false);
	/** Leaving, deleting, or making a member the owner, waiting for its confirmation. */
	let choice = $state.raw<
		| { kind: 'leave' }
		| { kind: 'delete' }
		| { kind: 'handBack' }
		| { kind: 'owner'; person: FriendAccount }
	>({ kind: 'leave' });
	let confirmOpen = $state(false);
	let editingRules = $state(false);
	let renaming = $state(false);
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

	const nameOf = (other: FriendAccount) => other.username ?? t('friends.noUsername');
	const ownerId = $derived(people?.members[0]?.id);
	const licenses = $derived(people?.licenses);
	const licensesLeft = $derived((licenses?.count ?? 0) > (licenses?.holders.length ?? 0));

	function ask(next: typeof choice): void {
		choice = next;
		confirmOpen = true;
	}

	const confirmation = $derived.by(() => {
		const name = group?.name ?? '';
		if (choice.kind === 'owner') {
			return {
				title: t('groups.confirmOwner.title', { name: nameOf(choice.person) }),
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
					? t('groups.confirmLeave.owner', { name: nameOf(next) })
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
	{#if code && licenses}
		{@const from = code}
		{@const holds = licenses.holders.includes(person.id)}
		<span class="pro">
			<span aria-hidden="true">{t('groups.pro')}</span>
			<Toggle
				label={t('groups.proFor', { name: nameOf(person) })}
				hideLabel
				checked={holds}
				disabled={busy || (!holds && !licensesLeft)}
				onChange={(on) => answer(() => groups.license(from, person.id, on))}
			/>
		</span>
	{/if}
	{#if code && person.id !== ownerId}
		{@const from = code}
		<Menu
			label={t('friends.actionsFor', { name: nameOf(person) })}
			items={[
				{
					value: 'owner',
					label: t('groups.makeOwner'),
					disabled: busy,
					onSelect: () => ask({ kind: 'owner', person })
				},
				{
					value: 'remove',
					label: t('groups.remove'),
					disabled: busy,
					onSelect: () => answer(() => groups.remove(from, person.id))
				}
			]}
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
						onSelect: () => ask({ kind: 'delete' })
					}
				]
			: [])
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
					none={{ icon: 'grimoire', text: t('none.games') }}
					person={(game) => game.storyteller}
					label={gameLabel}
					actions={gameActions}
				/>
				<GroupNotifyToggle {group} />
			</PageSection>
			<!-- Games scheduled ahead in this group (plan M117), under Games now. -->
			<ComingUp list={{ group: group.code }} />
			<GroupPolls {group} />
			<GroupDiscord {group} />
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
						icon="conduct"
						text={t('none.rules')}
					/>{/if}
			</PageSection>
			<!-- The owner has a switch beside their own name instead. -->
			{#if group.pro && !owner}
				<PageSection title={t('groups.pro')}>
					<div class="mine" data-testid="group-pro">
						<p class="from">
							{t('groups.proMine', { howLong: givenWords(group.pro) })}
							{t('groups.proHow')}
							{t('groups.proSeen')}
						</p>
						<Button
							variant="quiet"
							icon="undo"
							disabled={busy}
							onclick={() => ask({ kind: 'handBack' })}>{t('groups.handBack')}</Button
						>
					</div>
				</PageSection>
			{/if}
			{#if owner}
				<PageSection title={t('groups.requestsTitle')}>
					{#if people}
						<FriendRows
							items={people.requests}
							key={(person) => person.id}
							testid="group-requests"
							none={{ icon: 'friends', text: t('none.requests') }}
							person={(person) => person}
							label={personLabel}
							actions={requestActions}
						/>
					{:else}
						<p class="from">{t('friends.loading')}</p>
					{/if}
				</PageSection>
				<PageSection title={t('groups.membersTitle')}>
					{#if licenses}
						<p class="from" data-testid="group-licenses">
							{t('groups.proLicenses', {
								held: licenses.holders.length,
								count: licenses.count,
								howLong: givenWords(licenses)
							})}
							{t('groups.proHow')}
						</p>
					{/if}
					{#if people}
						<FriendRows
							items={people.members}
							key={(person) => person.id}
							testid="group-members"
							none={{ icon: 'groups', text: t('none.people') }}
							person={(person) => person}
							label={personLabel}
							actions={memberActions}
						/>
					{:else}
						<p class="from">{t('friends.loading')}</p>
					{/if}
				</PageSection>
			{/if}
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
		onConfirm={() => void change(() => confirmed(group.code))}
	/>
{/if}

<style>
	.title {
		display: block;
	}
	.pro {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		color: var(--on-surface-muted);
	}
	.mine {
		display: grid;
		justify-items: start;
		gap: var(--space-2);
	}
	.from {
		display: block;
		margin: 0;
		color: var(--on-surface-muted);
		font-size: 0.85rem;
	}
</style>
