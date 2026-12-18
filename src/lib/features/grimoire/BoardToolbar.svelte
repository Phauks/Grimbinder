<script lang="ts">
	import { prepareRoom, roomHost } from '#lib/features/room/host.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import GameLead from '#lib/features/shell/GameLead.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import CameraViewMenu from '#lib/features/voice/CameraViewMenu.svelte';
	import { gameCallOf } from '#lib/features/voice/game-call.svelte.ts';
	import type { Snippet } from 'svelte';
	import type { Grimoire } from './grimoire.svelte.ts';
	import ViewerShare from './ViewerShare.svelte';
	import RotateSeats from './seats/RotateSeats.svelte';
	import RoomMapTools from './seats/RoomMapTools.svelte';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import { canSpread } from '#lib/ui/seating/seat-layout.ts';
	import type { SeatArranging } from '#lib/features/board/seat-arranging.svelte.ts';
	import {
		countOff,
		leaveSeating,
		letPhonesMove,
		seatingInPane
	} from '#lib/features/grimoire/seats/seating-mode.svelte.ts';

	/**
	 * The bar over the board: the app's navigation, the grim cover and the pane's button, then
	 * Info tokens, Script, Share and the day timer. Everything else is in the pane (plan M86;
	 * Trevor, 2026-11-18). Arranging seats or placing one swaps in their own controls, at the same
	 * height, so the board never moves.
	 */
	interface Props {
		grimoire: Grimoire;
		/** A spectator: no Info tokens, and Share opens their own read-only part. */
		watching: boolean;
		seatArr: SeatArranging;
		/** A new seat waits for its place on the board. */
		placing: boolean;
		onCancelPlacing: () => void;
		/** Seating's Add seat: places a new seat, then comes back to Seating. */
		onAddSeat: () => void;
		/** The Grimoire is shown to a player: nothing over it but the X that ends it. */
		showing?: boolean;
		onStopShowing?: () => void;
		onInfo: () => void;
		onScript: () => void;
		onShare: () => void;
		/** Beside ☰: the grim cover, in the same place on the board and the day (Trevor). */
		lead?: Snippet;
		/**
		 * The day timer, last on the bar (Trevor, 2026-11-18), beside the pane; a phone has its
		 * whole timer in the board's corner instead (Trevor, 2026-11-19).
		 */
		timer?: Snippet;
	}

	let {
		grimoire,
		watching,
		seatArr,
		placing,
		onCancelPlacing,
		onAddSeat,
		showing = false,
		onStopShowing,
		onInfo,
		onScript,
		onShare,
		lead,
		timer
	}: Props = $props();
	const gameCall = gameCallOf();
	let viewerShareOpen = $state(false);
	/** The room map's tools, in a sheet from Seating's bar (beside the board they are in the pane). */
	let mapOpen = $state(false);
	const host = roomHost();
	const count = $derived(host.countOff);
	const seatingAction = $derived(t(host.seatingOpen ? 'room.seating.lock' : 'room.seating.unlock'));
	/** Seating's controls in this bar: on a phone, or while the pane shows another view. */
	const arranging = $derived(seatArr.arranging && !seatingInPane());
</script>

<!-- Left out of the board's picture (screenshot.ts): it is the app's, not the game's. -->
<div
	class="toolbar"
	class:seating={arranging && !placing}
	role="toolbar"
	aria-label="Grimoire"
	data-screenshot="skip"
>
	{#if placing}
		<!-- Before Seating's controls, so Add seat from Seating comes back to them. -->
		<span class="title">Add a seat</span>
		<Button variant="quiet" icon="close" onclick={onCancelPlacing}>Cancel</Button>
	{:else if arranging}
		<!-- Every Seating control here, alike (Trevor, 2026-11-01): icons on phones, their
		     words beside them where there is room, as the board's own tools. -->
		<span class="title arranging-title">{t('room.seating.title')}</span>
		<Button variant="quiet" icon="add" aria-label="Add seat" onclick={onAddSeat}
			><span class="tool-label">Add seat</span></Button
		>
		<!-- Unlocked, phones move their own seats; opens a room if none. The padlock shows which,
		     never a colour, and the words say what a tap does (Trevor, 2026-11-06). -->
		<Button
			variant="quiet"
			icon={host.seatingOpen ? 'unlock' : 'lock'}
			aria-label={seatingAction}
			onclick={() => letPhonesMove(!host.seatingOpen)}
			><span class="tool-label">{seatingAction}</span></Button
		>
		<Button variant="quiet" icon="countOff" aria-label={t('room.countOff.title')} onclick={countOff}
			><span class="tool-label">{t('room.countOff.title')}</span>{#if count}<span class="count"
					><CountBadge count={count.tokens.length} total={count.size} /></span
				>{/if}</Button
		>
		<!-- Distribute is in the Room map sheet with the furniture (where everyone sits in the
		     room), so the bar keeps seven squares across a phone. -->
		<Button
			variant="quiet"
			icon="roomMap"
			aria-label={t('room.map.title')}
			onclick={() => (mapOpen = true)}><span class="tool-label">{t('room.map.title')}</span></Button
		>
		<!-- The two rotations as one box split down the middle, beside Done, so the tools with
		     words sit together (Trevor, 2026-11-01), with the same edge as the buttons beside it. -->
		<RotateSeats {grimoire} />
		<Button
			variant="accent"
			icon="check"
			aria-label="Done"
			data-way-back
			onclick={() => leaveSeating(seatArr, grimoire)}><span class="tool-label">Done</span></Button
		>
	{:else if showing}
		<!-- Only the X, top right, so the player sees nothing of the Storyteller's controls
		     (Trevor, 2026-10-30). -->
		<span class="spacer"></span>
		<IconButton icon="close" label="Close" onclick={onStopShowing} />
	{:else}
		<!-- ☰ and the cover, in the same spot as on the day's sheet (GameLead). -->
		<GameLead>{@render lead?.()}</GameLead>
		<!-- Icons on phones; with their words on wider screens, where there is room. No
		     "View-Only" label on a spectator's board (Trevor, 2026-11-15). -->
		<span class="spacer"></span>
		<!-- A spectator opens Script and Share as players do, and reads the Day in the pane, as
		     the Storyteller does (Trevor, 2026-11-18); Info tokens, the cards the Storyteller
		     shows, isn't theirs (Trevor, 2026-11-15). -->
		<!-- Info tokens on every phone, in the room More left (Trevor, 2026-11-18). Not a
		     spectator's. -->
		<!-- Where the call's faces show (online play), while this board hosts a room. -->
		{#if !watching && gameCall?.call}<CameraViewMenu />{/if}
		{#if !watching}<Button
				variant="quiet"
				icon="info"
				aria-label="Info tokens"
				data-info-tokens=""
				onclick={onInfo}><span class="tool-label">Info tokens</span></Button
			>{/if}
		<!-- The players' copy of the script, exactly as /play shows it (Trevor, 2026-10-16),
		     before Share (Trevor, 2026-10-23). -->
		<Button variant="quiet" icon="script" aria-label="Script" onclick={onScript}
			><span class="tool-label">Script</span></Button
		>
		<!-- Sharing is never hidden in the menu (Trevor, 2026-10-16). Pointing at, focusing or
		     pressing it starts opening the room, so the code and QR are ready. -->
		<Button
			variant="quiet"
			icon="share"
			aria-label="Share"
			onpointerenter={watching ? undefined : prepareRoom}
			onfocus={watching ? undefined : prepareRoom}
			onpointerdown={watching ? undefined : prepareRoom}
			onclick={watching ? () => (viewerShareOpen = true) : onShare}
			><span class="tool-label">Share</span></Button
		>
		<!-- A spectator's own share screen, as players have (Trevor, 2026-11-15). -->
		{#if watching}<ViewerShare bind:open={viewerShareOpen} {grimoire} />{/if}
		{@render timer?.()}
	{/if}
</div>

<BottomSheet bind:open={mapOpen} title={t('room.map.title')}>
	<Button
		variant="quiet"
		icon="spread"
		disabled={!canSpread(grimoire.layout)}
		onclick={() => {
			seatArr.spread();
			mapOpen = false;
		}}>Distribute</Button
	>
	<RoomMapTools pieces={seatArr.pieces} onAdded={() => (mapOpen = false)} />
</BottomSheet>

<style>
	.toolbar {
		/* A fixed height, so swapping in the arranging controls never moves the board. */
		flex: none;
		box-sizing: border-box;
		height: var(--board-toolbar-height);
		display: flex;
		align-items: center;
		/* One spacing step everywhere (Trevor, 2026-10-16): the same inset from the screen's
	   top and sides as the board's margin, and between buttons, narrowing only on the
	   smallest phones so six buttons still fit at 320px. No dividing line: the dashed
	   outline shows the board's edge while arranging. */
		gap: var(--menu-gap);
		padding: var(--menu-inset) var(--menu-inset) 0;
	}
	/* Over a background, the toolbar's buttons get the reminder bank's backing, so they read
   on any image (Trevor, 2026-10-18). Only the toolbar's own: the grim cover is a <dialog>
   inside the toolbar, and its Player view's seats and buttons took this backing too (Trevor,
   2026-10-31: dark boxes over every seat). */
	:global(.grimoire:has(> .backdrop))
		.toolbar
		:global(
			button:not([data-variant='accent']):not([data-variant='danger']):not(
					[aria-pressed='true']
				):not(dialog *)
		) {
		background: var(--board-bar-background);
	}
	.title {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		font-family: var(--font-heading);
		color: var(--heading);
		white-space: nowrap;
		text-overflow: ellipsis;
	}
	.spacer {
		flex: 1;
		min-width: 0;
		text-align: center;
	}
	@container beside (max-width: 999.98px) {
		/* Below the width where Seating's words show, its tools need the whole bar; the
		   title keeps its space, so Done stays at the right. */
		.arranging-title {
			visibility: hidden;
		}
	}
	/* Seating's tools keep their size, all the same square on a phone. */
	.seating :global(.button),
	.seating :global(.icon-button) {
		flex: none;
	}
	/* A count on a button's corner, so the button keeps its size. It sits inside the button,
	   since ⋯ is at the screen's edge and a count over its corner was cut off (Trevor,
	   2026-10-28). */
	.toolbar :global(.button:has(> .count)) {
		position: relative;
	}
	.count {
		position: absolute;
		top: 0.15em;
		right: 0.15em;
		font-size: 0.75rem;
		pointer-events: none;
	}
	/* Solid, so the board's background never shows through; the day timer on the board has
	   the same fill and edge (Trevor, 2026-10-23). A hover still shows its wash. */
	.toolbar :global(.button[data-variant='quiet']:not(:hover):not([aria-pressed='true'])),
	.toolbar :global(.icon-button[data-outlined]:not([aria-pressed='true'])) {
		background: var(--surface);
	}
	/* Phones show the toolbar's icons only; wider screens add the words. */
	.toolbar :global(.tool-label) {
		display: none;
	}
	@container beside (max-width: 719.98px) {
		.toolbar:not(.seating) :global(.button:has(.tool-label)) {
			min-width: var(--tap-target);
			padding: 0;
			gap: 0;
		}
	}
	@container beside (min-width: 720px) {
		.toolbar :global(.tool-label) {
			display: inline;
		}
	}
	/* Seating's tools have their words from a tablet up, icons only on a phone (Trevor,
	   2026-11-01), tighter so all seven fit across a tablet. */
	@container beside (max-width: 699.98px) {
		.seating :global(.button:has(.tool-label)) {
			min-width: var(--tap-target);
			padding: 0;
			gap: 0;
		}
	}
	@container beside (min-width: 700px) {
		.seating :global(.tool-label) {
			display: inline;
		}
	}
	@container beside (min-width: 700px) and (max-width: 999.98px) {
		.seating {
			gap: var(--space-1);
		}
		.seating :global(.button:has(.tool-label)) {
			padding: 0 var(--space-2);
			gap: var(--space-1);
		}
		.seating :global(.tool-label) {
			font-size: 0.75em;
			letter-spacing: 0;
		}
	}
</style>
