<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { account } from '#lib/features/account/account.svelte.ts';
	import SignInNeeded from '#lib/features/account/SignInNeeded.svelte';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import FriendRows from '#lib/features/friends/FriendRows.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import Menu from '#lib/ui/primitives/Menu.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import GroupFormDialog from './GroupFormDialog.svelte';
	import { sayIfDiscordFailed } from './discord-failed.ts';
	import { readGroupLink, type GroupSummary } from '#lib/core/protocol/groups/groups-protocol.ts';
	import { groupChatId } from '#lib/core/protocol/messages/messages-protocol.ts';
	import { messages } from '#lib/features/messages/messages.svelte.ts';
	import { groups } from './groups.svelte.ts';

	/**
	 * Groups (plans F6, M119), in the menu under Social, apart from Friends (Trevor, 2026-12-18:
	 * "different from the friend system"): each group with how many are in it, its games now and,
	 * for its owner, the requests waiting; Open goes to its own page. A group asked to join waits
	 * for its owner, with Cancel request. + offers Join a group and New group. A group link
	 * (`/groups#group=…`) opens Join a group with its code in, once signed in.
	 */
	let form = $state<'new' | 'join'>('join');
	let formOpen = $state(false);
	let linked = $state('');
	/** A group link's code, waiting for sign-in before Join a group opens. */
	let waiting = $state<string>();
	let busy = $state(false);

	function openGroupLink(): void {
		const code = readGroupLink(location.hash);
		if (!code) return;
		history.replaceState(history.state, '', location.pathname);
		waiting = code;
	}

	$effect(() => {
		if (account.status !== 'signed-in' || !waiting) return;
		linked = waiting;
		waiting = undefined;
		form = 'join';
		formOpen = true;
	});

	onMount(() => {
		void groups.load();
		void messages.load();
		sayIfDiscordFailed();
		openGroupLink();
		window.addEventListener('hashchange', openGroupLink);
		return () => window.removeEventListener('hashchange', openGroupLink);
	});

	function startForm(mode: 'new' | 'join'): void {
		linked = '';
		form = mode;
		formOpen = true;
	}

	function open(code: string): void {
		void goto(resolve('/groups/[code]', { code }));
	}

	async function cancel(code: string): Promise<void> {
		busy = true;
		try {
			await groups.leave(code);
		} catch (e) {
			toast(t('friends.failed'), e instanceof Error ? e.message : String(e));
		} finally {
			busy = false;
		}
	}

	const unreadIn = ({ code }: GroupSummary) =>
		messages.chats?.find(({ id }) => id === groupChatId(code))?.unread ?? 0;

	function line(group: GroupSummary): string {
		if (group.pending) return t('groups.waiting');
		const parts = [
			t('groups.members', { count: group.members }),
			t('groups.gamesNow', { count: group.games.length })
		];
		if (group.requests) parts.push(t('groups.requests', { count: group.requests }));
		return parts.join(' · ');
	}
</script>

{#snippet groupLabel(group: GroupSummary)}
	<span class="name">{group.name}</span>
	<span class="line">{line(group)}</span>
{/snippet}

{#snippet groupActions(group: GroupSummary)}
	{@const unread = unreadIn(group)}
	{#if unread}
		<span aria-label={t('voice.chat.unread', { count: unread })}
			><CountBadge count={unread} warn testid="chat-unread" /></span
		>
	{/if}
	{#if group.pending}
		<Button variant="quiet" disabled={busy} onclick={() => void cancel(group.code)}
			>{t('groups.cancelRequest')}</Button
		>
	{:else}
		<Button variant={group.games.length ? 'accent' : 'quiet'} onclick={() => open(group.code)}
			>{t('groups.open')}</Button
		>
	{/if}
{/snippet}

<Page title={t('groups.title')}>
	<ErrorBoundary area="friends">
		{#if account.status === 'signed-in'}
			<PageSection title={t('groups.yours')}>
				{#snippet aside()}
					<Menu
						icon="add"
						label={t('groups.add')}
						items={[
							{ value: 'join', label: t('groups.join'), onSelect: () => startForm('join') },
							{ value: 'new', label: t('groups.new'), onSelect: () => startForm('new') }
						]}
					/>
				{/snippet}
				{#if groups.data}
					<FriendRows
						items={groups.data}
						key={(group) => group.code}
						testid="groups"
						none={{ icon: 'groups', text: t('none.groups'), fill: true }}
						label={groupLabel}
						actions={groupActions}
					/>
				{:else}
					<p class="line">{t('friends.loading')}</p>
				{/if}
			</PageSection>
		{:else}
			<SignInNeeded reason={t('groups.signedOut')} />
		{/if}
	</ErrorBoundary>
</Page>

<GroupFormDialog bind:open={formOpen} mode={form} initial={linked} ondone={open} />

<style>
	.name {
		display: block;
	}
	.line {
		display: block;
		margin: 0;
		color: var(--on-surface-muted);
		font-weight: var(--text-weight);
		font-size: 0.85rem;
	}
</style>
