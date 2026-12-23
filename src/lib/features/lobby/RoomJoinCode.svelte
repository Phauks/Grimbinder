<script lang="ts">
	import { formatRoomCode } from '#lib/core/sync/room-code.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { preferences } from '#lib/ui/preferences.svelte.ts';
	import QrCode from '#lib/ui/primitives/QrCode.svelte';
	import ShareCode from '#lib/ui/share/ShareCode.svelte';
	import { roomJoinLink } from '#lib/features/room/join-link.ts';

	/**
	 * How others join, in the middle of the Room's table: the QR code and the code under it, on
	 * every screen (Trevor, 2026-12-23: "Joincode in room should generate QR code"). It is as big
	 * as the space between the seats allows, and tapping it opens Share, which has it large.
	 */
	interface Props {
		code: string | undefined;
		/** A wide table's middle, with room for large type. */
		wide: boolean;
		onShare: () => void;
	}
	let { code, wide, onShare }: Props = $props();
</script>

<!-- Under a phone's ring there is more to scroll to, so the ring may be taller for the QR code. -->
<div class="join" class:wide data-tall-middle={!wide || undefined}>
	<div class="room">
		{#if code}<button type="button" class="qr" onclick={onShare} data-testid="room-qr"
				><QrCode
					value={roomJoinLink(code)}
					label={t('room.qrLabel')}
					modules={preferences.current.qrModules}
					finders={preferences.current.qrFinders}
				/></button
			>{/if}
	</div>
	<ShareCode label={t('room.joinCode')} value={code && formatRoomCode(code)} testid="room-code" />
</div>

<style>
	/* The code alone under the QR code, which says what it is for: its header is for screen
	   readers. */
	.join {
		--code-room: 3.5rem;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		justify-items: center;
		gap: var(--space-2);
		inline-size: 100%;
	}
	.join :global(.code) {
		font-size: 1.6rem;
	}
	.join :global(:is(.head, .code-row)) {
		justify-content: center;
	}
	.join :global(.head) {
		position: absolute;
		overflow: hidden;
		inline-size: 1px; /* px-ok: for screen readers only, as .visually-hidden */
		block-size: 1px; /* px-ok: as above */
		clip-path: inset(50%);
	}
	/* A wide table shows the header, unless it is low (a phone held sideways), and has large
	   type where the seats at its sides leave room for it. */
	@media (min-height: 32rem) {
		.join.wide {
			--code-room: 5.75rem;
		}
		.join.wide :global(.head) {
			position: static;
			inline-size: auto;
			block-size: auto;
			clip-path: none;
		}
		@container middle (min-width: 17rem) {
			.join.wide {
				--code-room: 7.25rem;
			}
			.join.wide :global(.code) {
				font-size: 2.6rem;
			}
		}
	}
	/* What the seats over and under the middle (SeatRing) leave once the code has its lines. */
	.room {
		container-type: size;
		display: grid;
		place-items: center;
		inline-size: 100%;
		block-size: clamp(0rem, calc(var(--core-height) - var(--code-room)), 14rem);
	}
	.qr {
		inline-size: min(100cqi, 100cqb);
		aspect-ratio: 1;
		padding: 0;
		border: 0;
		background: none;
		cursor: pointer;
	}
	/* Too small to scan: the code alone, and Share has the QR code. */
	@container (max-height: 4.5rem) {
		.qr {
			display: none;
		}
	}
</style>
