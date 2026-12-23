<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { account } from '#lib/features/account/account.svelte.ts';
	import PrivacyConsent from '#lib/features/account/PrivacyConsent.svelte';
	import SignInPanel from '#lib/features/account/SignInPanel.svelte';
	import { reportDialog } from '#lib/features/reports/report-dialog.svelte.ts';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import MessageButton from '#lib/features/messages/MessageButton.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Menu from '#lib/ui/primitives/Menu.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import type { PlayerName } from '#lib/core/data/index.ts';
	import AddFriendDialog from './AddFriendDialog.svelte';
	import FriendCodeDialog from './FriendCodeDialog.svelte';
	import FriendConfirm, { type Asked } from './FriendConfirm.svelte';
	import FriendName from './FriendName.svelte';
	import FriendRows from './FriendRows.svelte';
	import FriendSettingsDialog from './FriendSettingsDialog.svelte';
	import SeatFriendButton from './SeatFriendButton.svelte';
	import WaitingForYou from './WaitingForYou.svelte';
	import { roomJoinPath } from '#lib/features/room/join-link.ts';
	import { friendScripts } from './friend-scripts.svelte.ts';
	import { byGamesTogether, sinceUnit } from './friend-rules.ts';
	import { friends } from './friends.svelte.ts';
	import { clearPendingFriend, keepPendingFriend, pendingFriend } from './pending-friend.ts';
	import { readFriendLink, type FriendAccount, type RecentPlayer } from './friends-protocol.ts';

	/**
	 * Friends (plan F1; Trevor, 2026-12-22: layout A, everything on one page): what waits for an
	 * answer, friends, then recent players, side by side on a computer. Add friend, your friend
	 * code and the settings are the header's icons. Another account is shown by its username and
	 * profile icon, never its email.
	 */

	let adding = $state(false);
	let sharing = $state(false);
	let settings = $state(false);
	let busy = $state(false);
	/** A Block or Remove waiting for its confirmation. */
	let asked = $state<Asked | undefined>();
	let asking = $state(false);

	/** A username from a scanned friend code's link, filled into Add friend. */
	let linked = $state('');

	/**
	 * A friend link's username (`/friends#friend=…`), waiting to open Add friend. Signed out, it
	 * waits on the device while the page shows sign-in (plan F12).
	 */
	let waiting = $state<string | undefined>();

	function openFriendLink(): void {
		const username = readFriendLink(location.hash);
		if (!username) return;
		history.replaceState(history.state, '', location.pathname);
		keepPendingFriend(username);
		waiting = username;
	}

	// Signed in, the waiting name opens Add friend, which asks a new account for its username.
	$effect(() => {
		if (account.status !== 'signed-in' || !waiting) return;
		linked = waiting;
		adding = true;
		waiting = undefined;
		clearPendingFriend();
	});

	onMount(() => {
		void friends.load();
		void friendScripts.load();
		waiting = pendingFriend();
		openFriendLink();
		window.addEventListener('hashchange', openFriendLink);
		return () => window.removeEventListener('hashchange', openFriendLink);
	});

	// Signing in on this page loads the list too (friends.svelte.ts listens for it).

	const signedIn = $derived(account.status === 'signed-in' && !!account.user);
	/** Both answers are in, so the lists fill together and nothing moves under a finger. */
	const ready = $derived(!!friends.data && friendScripts.settled);
	const list = $derived(ready ? friends.data?.friends : undefined);
	const recent = $derived(ready ? byGamesTogether(friends.data?.recent) : undefined);

	const nameOf = (other: FriendAccount) => other.username ?? t('friends.noUsername');

	function ask(action: Asked['action'], other: FriendAccount): void {
		asked = { action, other };
		asking = true;
	}

	/** Runs a change; a failure shows in a toast. */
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

	/** A friend's presence as words (plan F5): in a game, or when they were last on. */
	function presenceText(other: FriendAccount): string | undefined {
		const presence = friends.data?.presence?.[other.id];
		if (presence?.inGame) return t('friends.presence.inGame');
		if (!presence?.lastSeen) return undefined;
		const { value, unit } = sinceUnit(presence.lastSeen, Date.now());
		return t('friends.presence.lastSeen', { when: intl.relative(value, unit) });
	}
</script>

{#snippet friendLabel(other: FriendAccount)}
	{@const presence = presenceText(other)}
	<FriendName {other}
		>{#snippet line()}{#if presence}<span data-testid="friend-presence">{presence}</span
				>{/if}{/snippet}</FriendName
	>
{/snippet}

{#snippet friendActions(other: FriendAccount)}
	{@const join = friends.data?.presence?.[other.id]?.join}
	{#if join}<Button variant="accent" href={roomJoinPath(join)}>{t('friends.presence.join')}</Button
		>{/if}
	<MessageButton to={other.id} name={nameOf(other)} />
	<Menu
		label={t('friends.actionsFor', { name: nameOf(other) })}
		items={[
			{ value: 'remove', label: t('friends.remove'), onSelect: () => ask('remove', other) },
			{ value: 'block', label: t('friends.block'), onSelect: () => ask('block', other) }
		]}
	/>
{/snippet}

<!-- Recent players (plan F3): who they are, what they were called in your last game together
     and how many you've played. -->
{#snippet recentLabel(other: RecentPlayer)}
	<FriendName {other}
		>{#snippet line()}{#if other.name}<PlayerBadge name={other.name as PlayerName} />{/if}<span
				>{t('friends.recent.games', { games: other.games })}</span
			>{/snippet}</FriendName
	>
{/snippet}

{#snippet recentActions(other: RecentPlayer)}
	<SeatFriendButton open target={{ recent: other.id }} known={other.state} iconOnly icon="add" />
	<Menu
		label={t('friends.actionsFor', { name: nameOf(other) })}
		items={[
			{ value: 'block', label: t('friends.block'), onSelect: () => ask('block', other) },
			{
				value: 'report',
				label: t('reports.content'),
				onSelect: () =>
					reportDialog.show({
						kind: 'removal',
						title: t('reports.about.profile', { name: nameOf(other) })
					})
			}
		]}
	/>
{/snippet}

<Page title={t('friends.title')}>
	{#snippet actions()}
		<IconButton
			icon="add"
			label={t('friends.add')}
			disabled={!signedIn}
			onclick={() => {
				linked = '';
				adding = true;
			}}
		/>
		<IconButton
			icon="share"
			label={t('friends.code')}
			disabled={!signedIn}
			onclick={() => (sharing = true)}
		/>
		<IconButton
			icon="settings"
			label={t('friends.settings')}
			disabled={!signedIn}
			onclick={() => (settings = true)}
		/>
	{/snippet}
	<ErrorBoundary area="friends">
		{#if signedIn}
			<div class="columns">
				<div class="waiting"><WaitingForYou {ready} {busy} {change} /></div>
				<div class="list">
					<PageSection title={t('friends.list')}>
						{#snippet aside()}
							{#if list}<CountBadge count={list.length} testid="friend-count" />{/if}
						{/snippet}
						<FriendRows
							items={list}
							problem={friends.error}
							key={(other) => other.id}
							testid="friend-list"
							none={{ icon: 'friends', text: t('none.friends'), fill: true }}
							person={(other) => other}
							label={friendLabel}
							actions={friendActions}
						/>
					</PageSection>
				</div>
				<div class="recent">
					<PageSection title={t('friends.recent')}>
						<FriendRows
							items={recent}
							problem={friends.error}
							key={(other) => other.id}
							testid="friend-recent"
							none={{ icon: 'players', text: t('none.recent') }}
							person={(other) => other}
							label={recentLabel}
							actions={recentActions}
						/>
					</PageSection>
				</div>
			</div>
		{:else}
			<section class="card" aria-labelledby="friends-sign-in">
				<h2 id="friends-sign-in">{t('friends.signIn')}</h2>
				<p class="muted">{t('friends.signedOut')}</p>
				{#if waiting}
					<!-- From someone's friend code: sign in here, then Add friend opens (plan F12). -->
					<SignInPanel bare />
				{:else}
					<Button variant="accent" href={resolve('/account')}>{t('friends.signIn')}</Button>
				{/if}
			</section>
		{/if}
	</ErrorBoundary>
</Page>

<AddFriendDialog bind:open={adding} initial={linked} />
<FriendCodeDialog bind:open={sharing} />
<FriendSettingsDialog bind:open={settings} {busy} {change} />
<FriendConfirm {asked} bind:open={asking} />
<PrivacyConsent />

<style>
	.columns {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-5);
	}
	/* Beside each other once the window has room for both next to an open sidebar. */
	@media (min-width: 75rem) {
		.columns {
			grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
			grid-template-rows: auto 1fr;
			column-gap: var(--space-6);
			align-items: start;
		}
		.list {
			grid-row: 1 / span 2;
			grid-column: 1;
		}
		.waiting,
		.recent {
			grid-column: 2;
		}
	}
	.muted {
		margin: 0;
		color: var(--on-surface-muted);
	}
	.card {
		display: grid;
		gap: var(--space-2);
		padding: var(--space-4);
		border: var(--card-border);
		border-radius: var(--card-radius);
		background: var(--card-background);
		justify-items: start;
	}
	.card h2 {
		margin: 0;
	}
</style>
