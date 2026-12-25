<script lang="ts">
	import { account } from '#lib/features/account/account.svelte.ts';
	import ProfileAvatar from '#lib/features/player/ProfileAvatar.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import SharePanel from '#lib/ui/share/SharePanel.svelte';
	import { friends } from './friends.svelte.ts';
	import { friendLink } from '#lib/core/protocol/friends/friends-protocol.ts';

	/**
	 * This account's own friend code (Trevor, 2026-10-29): a link others scan to add it, with
	 * its profile icon in the middle. None without a username, or while it can't be found.
	 */
	let { open = $bindable(false) }: { open?: boolean } = $props();

	const username = $derived(account.user?.username);
	const link = $derived(
		username && friends.data?.findable ? friendLink(location.origin, username) : undefined
	);
</script>

<Dialog bind:open title={t('friends.code')}>
	<SharePanel
		url={link}
		title={t('friends.code.share')}
		qrLabel={t('friends.code.qr')}
		pending={!username
			? t('friends.code.noUsername')
			: friends.data && !friends.data.findable
				? t('friends.code.hidden')
				: t('friends.loading')}
		qrCenterShape="square"
	>
		<!-- The Profile's own avatar, as Settings' Profile button shows it (Trevor, 2026-10-30). -->
		{#snippet qrCenter()}<span class="qr-icon"><ProfileAvatar /></span>{/snippet}
	</SharePanel>
</Dialog>

<style>
	.qr-icon {
		display: grid;
		width: 100%;
		height: 100%;
	}
</style>
