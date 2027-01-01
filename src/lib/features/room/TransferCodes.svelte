<script lang="ts">
	import { onDestroy } from 'svelte';
	import { formatRoomCode } from '#lib/core/sync/room-code.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ShareCode from '#lib/ui/share/ShareCode.svelte';
	import { roomHost } from './host.svelte.ts';
	import { roomTransfer } from './room-transfer.svelte.ts';
	import VoteTimeLeft from './VoteTimeLeft.svelte';

	/**
	 * The room's code and the open transfer's, for another device to type, with how long they
	 * work: Room transfer, and Add a Storyteller. The transfer ends as the dialog they are in
	 * closes (Trevor, 2026-10-31: no Stop transfer button).
	 */
	const host = roomHost();
	const transfer = roomTransfer();

	onDestroy(() => {
		if (transfer.code) transfer.stop();
	});
</script>

<ShareCode
	label={t('room.transfer.roomCode')}
	value={host.code && formatRoomCode(host.code)}
	testid="transfer-room-code"
/>
<ShareCode
	label={t('room.transfer.code')}
	value={transfer.code}
	testid="transfer-code"
	prefix={t('room.transfer.prefix')}
	hideable
/>
<!-- Always in its place, so what is below never moves. -->
<div class="time">
	<VoteTimeLeft
		endsAt={host.transfer?.endsAt}
		text={(time) => t('room.transfer.expires', { time })}
		endedText={t('room.transfer.expired')}
		testid="transfer-time"
	/>
</div>

<style>
	.time {
		min-height: 1.5em;
	}
</style>
