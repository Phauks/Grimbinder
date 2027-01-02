<script lang="ts">
	import { formatRoomCode } from '#lib/core/sync/room-code.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { preferences } from '#lib/ui/preferences.svelte.ts';
	import { rootRem } from '#lib/ui/layout/beside.ts';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import QrCode from '#lib/ui/primitives/QrCode.svelte';
	import { streamerMode } from '#lib/ui/streamer-mode.ts';
	import ShareCode from '#lib/ui/share/ShareCode.svelte';
	import SharePanel from '#lib/ui/share/SharePanel.svelte';
	import InviteFriends from '#lib/features/friends/InviteFriends.svelte';
	import { roomJoinLink } from '#lib/features/room/join-link.ts';

	/**
	 * How others join, in the middle of the Room's table and of a party game's while it gathers
	 * players: the QR code and the code under it, on every screen (Trevor, 2026-12-23: "Joincode
	 * in room should generate QR code"). It is as big as the space between the seats allows, and
	 * tapping it opens Share, which has it large and the link. That is the screen's one way to Share (Trevor, 2026-12-23: a Share button beside
	 * all this was a duplicate); a table too full for the QR code has a Share icon by the code.
	 */
	interface Props {
		code: string | undefined;
		/** A wide table's middle, with room for large type. */
		wide: boolean;
		/** What Share is named after: the Room, or the game gathering its players. */
		title: string;
		/**
		 * What friends are invited to, empty before a game is chosen; given on the device that runs
		 * the room, whose Share has its friends and groups too, as a game's (Trevor, 2027-01-02).
		 */
		invite?: string;
		/** A line is under a phone's ring for now, such as your name: the ring is that much lower. */
		low?: boolean;
	}
	let { code, wide, title, invite, low = false }: Props = $props();
	let sharing = $state(false);

	/** Under this many rem a QR code is too small to scan. */
	const SCANNABLE = 4.5;
	let height = $state<number>();
	/** Streamer mode has no QR code here, as on a full table. */
	const fits = $derived(
		!streamerMode() && (height === undefined || height > SCANNABLE * rootRem())
	);
</script>

<!-- Under a phone's ring there is more to scroll to, so the ring may be taller for the QR code. -->
<div
	class="join"
	data-testid="room-join"
	class:wide
	class:full={!fits}
	class:covered={streamerMode()}
	data-tall-middle={wide ? undefined : low ? 'low' : ''}
>
	<div class="room" bind:clientHeight={height}>
		{#if code && fits}<button
				type="button"
				class="qr"
				aria-label={t('room.share')}
				title={t('room.share')}
				onclick={() => (sharing = true)}
				data-testid="room-qr"
				><QrCode
					value={roomJoinLink(code)}
					label={t('room.qrLabel')}
					modules={preferences.current.qrModules}
					finders={preferences.current.qrFinders}
				/></button
			>{/if}
	</div>
	<ShareCode label={t('room.joinCode')} value={code && formatRoomCode(code)} testid="room-code">
		{#snippet action()}
			{#if code && !fits}<IconButton
					icon="share"
					label={t('room.share')}
					onclick={() => (sharing = true)}
				/>{/if}
		{/snippet}
	</ShareCode>
</div>

<Dialog bind:open={sharing} title={t('room.share')} shownToPlayers>
	<SharePanel
		url={code && roomJoinLink(code)}
		{title}
		qrLabel={t('room.qrLabel')}
		pending={t('room.openingRoom')}
		code={{ label: t('room.joinCode'), value: code && formatRoomCode(code) }}
		text={code && t('room.shareText', { code: formatRoomCode(code) })}
	/>
	{#if invite !== undefined}<InviteFriends {code} title={invite} />{/if}
</Dialog>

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
	/* No QR code: its icons take a line of their own under the code, clear of the side seats. */
	.join.full :global(.code-row) {
		flex-wrap: wrap;
		gap: 0 var(--space-2);
	}
	.join.full :global(.code) {
		flex-basis: 100%;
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
	/* Streamer mode: no room kept for a QR code that isn't there, so the code is in the middle. */
	.covered .room {
		display: none;
	}
	.qr {
		inline-size: min(100cqi, 100cqb);
		aspect-ratio: 1;
		padding: 0;
		border: 0;
		background: none;
		cursor: pointer;
	}
</style>
