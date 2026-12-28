<script lang="ts">
	import { givenWords } from '#lib/features/admin/act-words.ts';
	import FriendRows from '#lib/features/friends/FriendRows.svelte';
	import JoinRulesView from '#lib/features/join-rules/JoinRulesView.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Menu from '#lib/ui/primitives/Menu.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import type { FriendAccount } from '#lib/core/protocol/friends/friends-protocol.ts';
	import type {
		GroupMembersResponse,
		GroupSummary
	} from '#lib/core/protocol/groups/groups-protocol.ts';
	import { accountName, type GroupChoice } from './group-choice.ts';
	import GroupDiscord from './GroupDiscord.svelte';
	import { groups } from './groups.svelte.ts';

	/**
	 * "About and rules" on a group's page: for its owner the requests to join and the members (plan
	 * M119), and for everyone its rules, this member's Pro from it, and where it posts on Discord.
	 */
	interface Props {
		group: GroupSummary;
		/** For the owner, once they are in. */
		people?: GroupMembersResponse;
		busy: boolean;
		/** An owner's change to the members or requests. */
		onAnswer: (task: () => Promise<GroupMembersResponse>) => Promise<void>;
		onAsk: (choice: GroupChoice) => void;
		onEditRules: () => void;
	}
	let { group, people, busy, onAnswer, onAsk, onEditRules }: Props = $props();

	const code = $derived(group.code);
	const owner = $derived(group.owner === true);
	const ownerId = $derived(people?.members[0]?.id);
	const licenses = $derived(people?.licenses);
	const licensesLeft = $derived((licenses?.count ?? 0) > (licenses?.holders.length ?? 0));
</script>

{#snippet personLabel(person: FriendAccount)}{accountName(person)}{/snippet}

{#snippet requestActions(person: FriendAccount)}
	{@const asked = code}
	<Button
		variant="accent"
		disabled={busy}
		onclick={() => onAnswer(() => groups.answer(asked, person.id, true))}
		>{t('groups.approve')}</Button
	>
	<Button
		variant="quiet"
		disabled={busy}
		onclick={() => onAnswer(() => groups.answer(asked, person.id, false))}
		>{t('groups.decline')}</Button
	>
{/snippet}

{#snippet memberActions(person: FriendAccount)}
	{#if licenses}
		{@const from = code}
		{@const holds = licenses.holders.includes(person.id)}
		<span class="pro">
			<span aria-hidden="true">{t('groups.pro')}</span>
			<Toggle
				label={t('groups.proFor', { name: accountName(person) })}
				hideLabel
				checked={holds}
				disabled={busy || (!holds && !licensesLeft)}
				onChange={(on) => onAnswer(() => groups.license(from, person.id, on))}
			/>
		</span>
	{/if}
	{#if person.id !== ownerId}
		{@const from = code}
		<Menu
			label={t('friends.actionsFor', { name: accountName(person) })}
			items={[
				{
					value: 'owner',
					label: t('groups.makeOwner'),
					disabled: busy,
					onSelect: () => onAsk({ kind: 'owner', person })
				},
				{
					value: 'remove',
					label: t('groups.remove'),
					disabled: busy,
					onSelect: () => onAnswer(() => groups.remove(from, person.id))
				}
			]}
		/>
	{/if}
{/snippet}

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
{/if}
<!-- What members accepted to join, and what the next asker reads (Trevor, 2026-12-18). -->
<PageSection title={t('join-rules.title')}>
	{#snippet aside()}
		{#if owner}
			<IconButton icon="edit" label={t('join-rules.edit')} onclick={onEditRules} />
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
				onclick={() => onAsk({ kind: 'handBack' })}>{t('groups.handBack')}</Button
			>
		</div>
	</PageSection>
{/if}
{#if owner}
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

<GroupDiscord {group} />

<style>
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
		margin: 0;
		color: var(--on-surface-muted);
		font-size: 0.85rem;
	}
</style>
