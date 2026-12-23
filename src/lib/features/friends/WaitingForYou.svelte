<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { roomJoinPath } from '#lib/features/room/join-link.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import FriendName from './FriendName.svelte';
	import FriendRows from './FriendRows.svelte';
	import { scriptOpenHref } from './friend-links.ts';

	import { friendScripts } from './friend-scripts.svelte.ts';
	import { friends } from './friends.svelte.ts';
	import { waitingItems, type WaitingItem } from './waiting.ts';

	/**
	 * Everything that waits for an answer, in one card (Trevor, 2026-12-22: layout A): game
	 * invites first, since a game won't wait, then friend requests, then scripts friends sent.
	 */
	interface Props {
		/** Both lists have loaded, so the card is filled in one step. */
		ready: boolean;
		busy: boolean;
		change: (task: () => Promise<void>) => Promise<void>;
	}

	let { ready, busy, change }: Props = $props();

	const items = $derived(ready ? waitingItems(friends.data, friendScripts.data?.inbox) : undefined);

	const lineOf = (item: WaitingItem) =>
		item.kind === 'request'
			? t('friends.waiting.request')
			: item.kind === 'script'
				? t('friends.waiting.script', { name: item.script.name })
				: item.invite.title
					? t('friends.waiting.invite', { title: item.invite.title })
					: t('friends.waiting.inviteNoTitle');

	const dismiss = (item: WaitingItem) =>
		change(() =>
			item.kind === 'request'
				? friends.act('decline', item.from.id)
				: item.kind === 'script'
					? friendScripts.dismiss(item.script.id)
					: friends.dismissInvite(item.invite.id)
		);
</script>

{#snippet label(item: WaitingItem)}
	<FriendName other={item.from}>{#snippet line()}{lineOf(item)}{/snippet}</FriendName>
{/snippet}

{#snippet actions(item: WaitingItem)}
	{#if item.kind === 'invite'}
		<Button variant="accent" href={roomJoinPath(item.invite.code)}
			>{t('friends.invites.join')}</Button
		>
	{:else if item.kind === 'request'}
		<Button
			variant="accent"
			disabled={busy}
			onclick={() => change(() => friends.act('accept', item.from.id))}
			>{t('friends.accept')}</Button
		>
	{:else}
		<Button variant="quiet" href={scriptOpenHref(item.script.hash)}
			>{t('friends.scripts.open')}</Button
		>
	{/if}
	<IconButton
		icon="close"
		label={t(item.kind === 'script' ? 'friends.scripts.dismiss' : 'friends.decline')}
		disabled={busy}
		onclick={() => void dismiss(item)}
	/>
{/snippet}

<PageSection title={t('friends.waiting')} card>
	{#snippet aside()}
		{#if items?.length}<CountBadge count={items.length} warn testid="friend-waiting-count" />{/if}
	{/snippet}
	<FriendRows
		{items}
		problem={friends.error}
		key={(item) => item.key}
		testid="friend-waiting"
		none={{ icon: 'messages', text: t('none.waiting') }}
		person={(item) => item.from}
		{label}
		{actions}
	/>
</PageSection>
