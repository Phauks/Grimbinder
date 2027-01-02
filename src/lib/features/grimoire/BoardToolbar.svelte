<script lang="ts">
	import { prepareRoom, roomHost } from '#lib/features/room/host.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import GameLead from '#lib/features/shell/GameLead.svelte';
	import GameLogo from '#lib/features/shell/GameLogo.svelte';
	import GameToolbar from '#lib/features/shell/GameToolbar.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import PanelMoveButton from '#lib/ui/layout/PanelMoveButton.svelte';
	import PaneShutButton from '#lib/ui/layout/PaneShutButton.svelte';
	import PaneWindowButton from '#lib/ui/layout/PaneWindowButton.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import { sidePane } from '#lib/features/room/side-pane.svelte.ts';
	import CallControls from '#lib/features/voice/CallControls.svelte';
	import { gameCallOf } from '#lib/features/voice/game-call.svelte.ts';
	import type { Snippet } from 'svelte';
	import type { Grimoire } from './grimoire.svelte.ts';
	import TownPreviewButton from './TownPreviewButton.svelte';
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
		roomMapSheet,
		seatingInPane
	} from '#lib/features/grimoire/seats/seating-mode.svelte.ts';

	/**
	 * The bar over the board: the app's navigation, the grim cover and the pane's button, then
	 * See as Town, Script, Info tokens, Share and the day timer. Everything else is in the pane
	 * (plan M86; Trevor, 2026-11-18). Arranging seats or placing one swaps in their own controls,
	 * at the same height, so the board never moves.
	 */
	interface Props {
		grimoire: Grimoire;
		/** It is night, for the logo's moons. */
		night: boolean;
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
		night,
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
	const host = roomHost();
	const count = $derived(host.countOff);
	const seatingAction = $derived(t(host.seatingOpen ? 'room.seating.lock' : 'room.seating.unlock'));
	/** Seating's controls in this bar: on a phone, or while the pane shows another view. */
	const arranging = $derived(seatArr.arranging && !seatingInPane());
	/** What the pane beside the board also opens, which gives way first in a narrow bar (GameToolbar). */
	const inPane = (what: 'script' | 'share') =>
		sidePane.beside && !sidePane.own.out && !watching ? what : undefined;
</script>

<!-- The one row over a game's board, shared with a player's (GameToolbar). -->
<GameToolbar label={t('room.board')} seating={arranging && !placing}>
	{#if placing}
		<!-- Before Seating's controls, so Add seat from Seating comes back to them. -->
		<span class="title" data-frame="words">Add a seat</span>
		<Button variant="quiet" icon="close" onclick={onCancelPlacing}>Cancel</Button>
	{:else if arranging}
		<!-- Every Seating control here, alike (Trevor, 2026-11-01): icons on phones, their
		     words beside them where there is room, as the board's own tools. -->
		<span class="title arranging-title" data-frame="words">{t('room.seating.title')}</span>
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
			onclick={() => (roomMapSheet.open = true)}
			><span class="tool-label">{t('room.map.title')}</span></Button
		>
		<!-- The two rotations as one box split down the middle, beside Done, so the tools with
		     words sit together (Trevor, 2026-11-01), with the same edge as the buttons beside it. -->
		<RotateSeats {grimoire} onBar />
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
		     "View-Only" label on a spectator's board (Trevor, 2026-11-15). The logo is in the free
		     stretch between, where it fits. -->
		<GameLogo {night} />
		<!-- A spectator opens Script and Share as players do, and reads the Day in the pane, as
		     the Storyteller does (Trevor, 2026-11-18); Info tokens, the cards the Storyteller
		     shows, isn't theirs (Trevor, 2026-11-15). -->
		<!-- Your microphone and camera, where no bottom bar has them (Trevor, 2026-12-22). -->
		{#if !watching && sidePane.beside && gameCall?.call?.reachable}<CallControls
				call={gameCall.call}
			/>{/if}
		<!-- What others see, side by side (Trevor, 2026-12-23): the town, then the players' screen.
		     The town is first, so it moves no other button when the room opens. -->
		{#if !watching}<TownPreviewButton />{/if}
		<!-- The players' copy of the script, exactly as /play shows it (Trevor, 2026-10-16),
		     before Share (Trevor, 2026-10-23). -->
		<Button
			variant="quiet"
			icon="script"
			aria-label="Script"
			data-in-pane={inPane('script')}
			onclick={onScript}><span class="tool-label">Script</span></Button
		>
		<!-- Info tokens on every phone, in the room More left (Trevor, 2026-11-18). Not a
		     spectator's. -->
		{#if !watching}<Button
				variant="quiet"
				icon="info"
				aria-label="Info tokens"
				data-info-tokens=""
				onclick={onInfo}><span class="tool-label">Info tokens</span></Button
			>{/if}
		<!-- Sharing is never hidden in the menu (Trevor, 2026-10-16). Pointing at, focusing or
		     pressing it starts opening the room, so the code and QR are ready. -->
		<Button
			variant="quiet"
			icon="share"
			aria-label="Share"
			data-in-pane={inPane('share')}
			onpointerenter={watching ? undefined : prepareRoom}
			onfocus={watching ? undefined : prepareRoom}
			onpointerdown={watching ? undefined : prepareRoom}
			onclick={watching ? () => (viewerShareOpen = true) : onShare}
			><span class="tool-label">Share</span></Button
		>
		<!-- A spectator's own share screen, as players have (Trevor, 2026-11-15). -->
		{#if watching}<ViewerShare bind:open={viewerShareOpen} {grimoire} />{/if}
		{@render timer?.()}
		<PanelMoveButton choice={sidePane} />
		{#if sidePane.beside}<PaneWindowButton own={sidePane.own} /><PaneShutButton
				choice={sidePane}
			/>{/if}
	{/if}
</GameToolbar>

<BottomSheet bind:open={roomMapSheet.open} title={t('room.map.title')}>
	<Button
		variant="quiet"
		icon="spread"
		disabled={!canSpread(grimoire.layout)}
		onclick={() => {
			seatArr.spread();
			roomMapSheet.open = false;
		}}>Distribute</Button
	>
	<RoomMapTools room={seatArr.room} onAdded={() => (roomMapSheet.open = false)} />
</BottomSheet>

<style>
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
	:global(.game-toolbar.toolbar.seating) :global(:is(.button, .icon-button)) {
		flex: none;
	}
	.count {
		position: absolute;
		top: 0.15em;
		right: 0.15em;
		font-size: 0.75rem;
		pointer-events: none;
	}
	/* Seating's tools have their words from a tablet up, icons only on a phone (Trevor,
	   2026-11-01), tighter so all seven fit across a tablet. */
	@container beside (max-width: 699.98px) {
		:global(.game-toolbar.toolbar.seating) :global(.button:has(.tool-label)) {
			min-width: var(--tap-target);
			padding: 0;
			gap: 0;
		}
	}
	@container beside (min-width: 700px) {
		:global(.game-toolbar.toolbar.seating) :global(.tool-label) {
			display: inline;
		}
	}
	@container beside (min-width: 700px) and (max-width: 999.98px) {
		:global(.game-toolbar.toolbar.seating) {
			gap: var(--space-1);
		}
		:global(.game-toolbar.toolbar.seating) :global(.button:has(.tool-label)) {
			padding: 0 var(--space-2);
			gap: var(--space-1);
		}
		:global(.game-toolbar.toolbar.seating) :global(.tool-label) {
			font-size: 0.75em;
			letter-spacing: 0;
		}
	}
</style>
