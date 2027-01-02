<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { roomHost } from '#lib/features/room/host.svelte.ts';
	import RoomTransferDialog from './RoomTransferDialog.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import { sessionDialogs } from './session-dialogs.svelte.ts';

	/**
	 * The dialogs More's Session and Call's Public listing open, kept with the board
	 * (session-dialogs.svelte.ts).
	 */
</script>

<RoomTransferDialog bind:open={sessionDialogs.transfer} />
<LazyDialog
	load={() => import('#lib/features/public-games/ListingDialog.svelte')}
	bind:open={sessionDialogs.listing}
	where="game"
/>

<!-- Close room deletes the room and sends every phone out (Trevor, 2026-10-26). -->
<ConfirmDialog
	bind:open={sessionDialogs.closeRoom}
	title={t('room.closeRoomTitle')}
	danger
	onConfirm={() => roomHost().close()}
>
	<p class="dialog-text">{t('room.closeRoomText')}</p>
</ConfirmDialog>

<style>
	.dialog-text {
		margin: 0;
	}
</style>
