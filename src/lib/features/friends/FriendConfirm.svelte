<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { friends } from './friends.svelte.ts';

	/**
	 * Asks before a Block or Remove friend, from the Friends page or someone's profile, where a
	 * stranger is known by username alone.
	 */
	export type Asked =
		| { action: 'block' | 'remove'; other: { id: string; username: string | null } }
		| { action: 'block'; other: { id?: undefined; username: string } };

	let { asked, open = $bindable(false) }: { asked: Asked | undefined; open?: boolean } = $props();

	let busy = $state(false);

	async function confirm({ action, other }: Asked): Promise<void> {
		busy = true;
		try {
			await (other.id === undefined
				? friends.block(other.username)
				: friends.act(action, other.id));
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
