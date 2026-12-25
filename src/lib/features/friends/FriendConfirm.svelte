<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import type { SeatFriendTarget } from '#lib/core/protocol/friends/friends-protocol.ts';
	import { friends } from './friends.svelte.ts';

	/**
	 * Asks before a Block or Remove friend, from the Friends page or someone's profile, where a
	 * stranger is known by username alone, or by their seat in a live game.
	 */
	export type Asked =
		| { action: 'block' | 'remove'; other: { id: string; username: string | null } }
		| { action: 'block'; other: { id?: undefined; username: string } }
		/** Someone in a live game, by their seat and the name they play under. */
		| { action: 'block'; other: { id?: undefined; username: string; seat: SeatFriendTarget } };

	let {
		asked,
		open = $bindable(false),
		onDone
	}: { asked: Asked | undefined; open?: boolean; onDone?: () => void } = $props();

	let busy = $state(false);

	async function confirm({ action, other }: Asked): Promise<void> {
		busy = true;
		try {
			await ('seat' in other
				? friends.seat({ ...other.seat, block: true })
				: other.id === undefined
					? friends.block(other.username)
					: friends.act(action, other.id));
			onDone?.();
		} catch (e) {
			toast(t('friends.failed'), e instanceof Error ? e.message : String(e));
		} finally {
			busy = false;
		}
	}
</script>

{#if asked}
	{@const block = asked.action === 'block'}
	<ConfirmDialog
		bind:open
		danger
		title={t(block ? 'friends.confirmBlock.title' : 'friends.confirmRemove.title', {
			name: asked.other.username ?? t('friends.noUsername')
		})}
		description={t(block ? 'friends.confirmBlock.text' : 'friends.confirmRemove.text')}
		disabled={busy}
		onConfirm={() => void confirm(asked)}
	/>
{/if}
