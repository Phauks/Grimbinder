<script lang="ts">
	import { formatRoomCode } from '#lib/core/sync/room-code.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import QrCode from '#lib/ui/primitives/QrCode.svelte';
	import ShareCode from '#lib/ui/share/ShareCode.svelte';
	import { roomJoinLink } from '#lib/features/room/join-link.ts';

	/**
	 * How others join, in the middle of the Room's table: the code, over it its QR code where the
	 * table has the room (on a phone Share has it).
	 */
	let { code, wide }: { code: string | undefined; wide: boolean } = $props();
</script>

<div class="join" class:wide>
	{#if wide}<div class="qr">
			{#if code}<QrCode value={roomJoinLink(code)} label={t('room.qrLabel')} />{/if}
		</div>{/if}
	<ShareCode label={t('room.joinCode')} value={code && formatRoomCode(code)} testid="room-code" />
</div>

<style>
	.join {
		display: grid;
		justify-items: center;
		gap: var(--space-2);
	}
	.join :global(.code) {
		font-size: 1.6rem;
	}
	.join :global(:is(.head, .code-row)) {
		justify-content: center;
	}
	.qr {
		inline-size: min(14rem, 60cqi);
		aspect-ratio: 1;
	}
	.wide :global(.code) {
		font-size: 2.6rem;
	}
</style>
