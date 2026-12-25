<script lang="ts">
	import { account } from '#lib/features/account/account.svelte.ts';
	import UsernameDialog from '#lib/features/account/UsernameDialog.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import SettingToggle from '#lib/ui/settings/SettingToggle.svelte';
	import FriendName from './FriendName.svelte';
	import FriendRows from './FriendRows.svelte';
	import InvitePushToggle from './InvitePushToggle.svelte';
	import { profileHref, scriptOpenHref } from './friend-links.ts';
	import { friendScripts } from './friend-scripts.svelte.ts';
	import type { PublishedScript } from '#lib/core/protocol/friends/friend-scripts-protocol.ts';
	import { friends } from './friends.svelte.ts';
	import type { FriendAccount } from '#lib/core/protocol/friends/friends-protocol.ts';

	/**
	 * What the Friends page keeps behind its gear (Trevor, 2026-12-22: layout A, everything on
	 * one page): who can find you and see you, your profile's scripts, requests you sent and
	 * people you blocked.
	 */
	interface Props {
		open?: boolean;
		busy: boolean;
		/** Runs a change, with the page's busy state and its failure toast. */
		change: (task: () => Promise<void>) => Promise<void>;
	}

	let { open = $bindable(false), busy, change }: Props = $props();

	let naming = $state(false);
	const data = $derived(friends.data);
	const username = $derived(account.user?.username);
</script>

{#snippet person(other: FriendAccount)}<FriendName {other} />{/snippet}

{#snippet outgoingActions(other: FriendAccount)}
	<Button
		variant="quiet"
		disabled={busy}
		onclick={() => change(() => friends.act('cancel', other.id))}>{t('friends.cancel')}</Button
	>
{/snippet}

{#snippet blockedActions(other: FriendAccount)}
	<Button
		variant="quiet"
		disabled={busy}
		onclick={() => change(() => friends.act('unblock', other.id))}>{t('friends.unblock')}</Button
	>
{/snippet}

{#snippet publishedLabel(script: PublishedScript)}{script.name}{/snippet}

{#snippet publishedActions(script: PublishedScript)}
	<Button variant="quiet" href={scriptOpenHref(script.hash)}>{t('friends.scripts.open')}</Button>
	<DeleteButton
		label={t('friends.scripts.unpublish', { name: script.name })}
		disabled={busy}
		onclick={() => change(() => friendScripts.setPublished(script, false))}
	/>
{/snippet}

<Dialog bind:open title={t('friends.settings')}>
	<dl class="you">
		<dt>{t('friends.yourUsername')}</dt>
		<dd data-testid="friends-username">{username ?? t('common.none')}</dd>
		<dd>
			<IconButton icon="edit" label={t('account.username.title')} onclick={() => (naming = true)} />
		</dd>
	</dl>
	<SettingToggle
		label={t('friends.findable')}
		checked={data?.findable ?? true}
		disabled={!data || busy}
		onChange={(findable) => void change(() => friends.setFindable(findable))}
	/>
	<SettingToggle
		label={t('friends.presence.show')}
		checked={data?.showPresence ?? true}
		disabled={!data || busy}
		onChange={(show) => void change(() => friends.setShowPresence(show))}
	/>
	<InvitePushToggle />

	<PageSection title={t('friends.sent')} level={3}>
		<FriendRows
			items={data?.outgoing}
			problem={friends.error}
			key={(other) => other.id}
			testid="friend-outgoing"
			none={{ icon: 'friends', text: t('none.requests') }}
			person={(other) => other}
			label={person}
			actions={outgoingActions}
		/>
	</PageSection>

	<PageSection title={t('friends.blocked')} level={3}>
		<FriendRows
			items={data?.blocked}
			problem={friends.error}
			key={(other) => other.id}
			testid="friend-blocked"
			none={{ icon: 'block', text: t('none.blocked') }}
			person={(other) => other}
			label={person}
			actions={blockedActions}
		/>
	</PageSection>

	<PageSection title={t('friends.profile')} level={3}>
		{#snippet aside()}
			<Button
				variant="quiet"
				href={username ? profileHref(username) : undefined}
				disabled={!username}>{t('friends.profile.open')}</Button
			>
		{/snippet}
		<FriendRows
			items={friendScripts.data?.published}
			key={(script) => script.hash}
			testid="profile-scripts"
			none={{ icon: 'script', text: t('none.scripts') }}
			label={publishedLabel}
			actions={publishedActions}
		/>
	</PageSection>
</Dialog>

<UsernameDialog bind:open={naming} />

<style>
	.you {
		display: grid;
		grid-template-columns: auto 1fr auto;
		align-items: center;
		gap: var(--space-2) var(--space-3);
		margin: 0;
	}
	.you dt {
		color: var(--on-surface-muted);
	}
	.you dd {
		margin: 0;
		overflow-wrap: anywhere;
	}
</style>
