<script lang="ts">
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { untrack, type Snippet } from 'svelte';
	import GameSettingsGroup from '#lib/features/game-settings/GameSettingsGroup.svelte';
	import { settingsGroups } from '#lib/features/game-settings/settings-groups.ts';
	import type { SeatArranging } from '#lib/features/board/seat-arranging.svelte.ts';
	import type { Grimoire } from '#lib/features/grimoire/grimoire.svelte.ts';
	import RoomMapTools from '#lib/features/grimoire/seats/RoomMapTools.svelte';
	import {
		enterSeating,
		leaveSeating,
		mapInPane
	} from '#lib/features/grimoire/seats/seating-mode.svelte.ts';
	import { gameCallOf } from '#lib/features/voice/game-call.svelte.ts';
	import PaneFooter from '#lib/ui/layout/PaneFooter.svelte';
	import Collapsible, { showSection } from '#lib/ui/primitives/Collapsible.svelte';
	import PaneRoomMap from './PaneRoomMap.svelte';
	import { gameSettings } from '#lib/features/game-settings/game-settings.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { roomHost } from '#lib/features/room/host.svelte.ts';
	import SwitchPlace from '#lib/features/room/move/SwitchPlace.svelte';
	import { roomTransfer } from '#lib/features/room/room-transfer.svelte.ts';
	import { sessionDialogs } from './session-dialogs.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { sidePane } from '#lib/features/room/side-pane.svelte.ts';
	import { toast } from '#lib/ui/primitives/toaster.ts';

	/**
	 * More's Session (Trevor, 2026-10-30: "pre and post game"; moved from the board's ⋯ menu into
	 * the pane, 2026-11-18). What this moment of the game needs is first, then the room map, each
	 * group of this game's settings and the online room as sections that open in place, one at a
	 * time as Theme's do (Trevor, 2026-12-23), and End game is always in view at the foot. Items
	 * that can't be used now are left out, not greyed (Trevor, 2026-10-27). A spectator's Session
	 * has only Game info, as their ⋯ had (Trevor, 2026-11-15).
	 */
	interface Props {
		/** Game info is here only while the board's corner is hidden. */
		gameInfo: boolean;
		/** An ended game offers Reopen and New game in place of End game. */
		ended: boolean;
		onGameInfo: () => void;
		grimoire: Grimoire;
		seatArr: SeatArranging;
		/** A Fabled, Loric or special rule for this game (moved from Seats, Trevor 2026-12-23). */
		onAddRule: () => void;
		/** Back to Character selection; only until Start game (Trevor, 2026-10-24). */
		onCharacterSelection?: () => void;
		/** The draw's Add late player once the draw is done, until Start game. */
		onLatePlayer?: () => void;
		onReopen?: () => void;
		/** New game, which asks to end this one first. */
		newGame?: { begin(): void };
		onEnd?: () => void;
		/** A spectator's: only Game info. */
		watching?: boolean;
		/**
		 * Players' feedback, last, once the game is over: unseen during the game (Trevor,
		 * 2026-11-19: "We shouldn't even see player feedback section during the game").
		 */
		feedback?: Snippet;
	}

	let {
		gameInfo,
		ended,
		onGameInfo,
		grimoire,
		seatArr,
		onAddRule,
		onCharacterSelection,
		onLatePlayer,
		onReopen,
		newGame,
		onEnd,
		watching = false,
		feedback
	}: Props = $props();

	/** A phone's sheet closes first, so what the item opens or starts is on the board. */
	function act(action: () => void) {
		sidePane.hide();
		action();
	}

	const host = roomHost();
	const gameCall = gameCallOf();
	const gameId = $derived(gameSettings.gameId);
	const GROUP = 'pane-session';
	const MAP = 'session-room-map';
	// The room map opens by itself for a game played in person and starts closed for one played
	// online (Trevor, 2026-12-23), once for each game; after that the last section opened stays.
	untrack(() => {
		if (watching || sessionDialogs.mapShownFor === grimoire.game.gameId) return;
		sessionDialogs.mapShownFor = grimoire.game.gameId;
		const online = host.lobby?.place === 'online' || !!gameCall?.call?.on;
		showSection(GROUP, MAP, !online);
	});

	/** Edit map: the map's tools here beside the board, or in the top bar on a phone. */
	function editMap() {
		sidePane.hide();
		enterSeating(seatArr, 'session');
	}
	/** Opens the transfer's codes, starting a transfer when none is open. */
	async function openTransfer() {
		const transfer = roomTransfer();
		if (!transfer.code && !(await transfer.start())) toast(t('room.transfer.failed'));
		else sessionDialogs.transfer = true;
	}
</script>

{#if !watching && mapInPane(seatArr)}
	<div class="session" data-testid="pane-session">
		<div class="scroll" {@attach moreGlow}>
			<h3 class="heading">{t('room.map.title')}</h3>
			<RoomMapTools room={seatArr.room} />
		</div>
		<PaneFooter>
			<span class="spacer"></span>
			<Button
				variant="accent"
				icon="check"
				data-way-back
				onclick={() => leaveSeating(seatArr, grimoire)}>{t('room.map.done')}</Button
			>
		</PaneFooter>
	</div>
{:else}
	<div class="session" data-testid="pane-session">
		<div class="scroll" {@attach moreGlow}>
			{#if watching}
				{#if gameInfo}
					<div class="now">{@render info()}</div>
				{:else}
					<NoneState icon="info" text={t('none.info')} fill />
				{/if}
			{:else}
				<div class="now">{@render now()}</div>
				<div class="sections">{@render sections()}</div>
				{#if feedback}<div class="feedback">{@render feedback()}</div>{/if}
			{/if}
		</div>
		{#if !watching && !ended}
			<PaneFooter>
				<span class="end">
					<Button variant="danger" icon="close" onclick={() => onEnd && act(onEnd)}>End game</Button
					>
				</span>
			</PaneFooter>
		{/if}
	</div>
{/if}

{#snippet info()}
	<Button variant="quiet" icon="info" onclick={() => act(onGameInfo)}>Game info</Button>
{/snippet}

<!-- What this moment needs: before Start game, or once the game has ended, then the rest. -->
{#snippet now()}
	{#if onCharacterSelection}
		<Button variant="quiet" icon="bag" onclick={() => act(onCharacterSelection)}>
			{t('setup.characterSelection')}
		</Button>
	{/if}
	{#if onLatePlayer}
		<Button
			variant="quiet"
			icon="latePlayer"
			data-testid="menu-late-player"
			onclick={() => act(onLatePlayer)}
		>
			{t('late-player.button')}
		</Button>
	{/if}
	<!-- New game takes End game's place once the game has ended (Trevor, 2026-10-26). -->
	{#if ended}
		<div class="pair">
			{#if newGame}
				<Button variant="quiet" icon="add" onclick={() => act(() => newGame.begin())}>
					{t('setup.newGame')}
				</Button>
			{/if}
			<Button
				variant="quiet"
				icon="undo"
				aria-label="Reopen game"
				onclick={() => onReopen && act(onReopen)}>Reopen</Button
			>
		</div>
	{/if}
	<div class="pair">
		<Button variant="quiet" icon="fabled" onclick={() => act(onAddRule)}>
			{t('modes.addRule')}
		</Button>
		{#if gameInfo}{@render info()}{/if}
	</div>
{/snippet}

{#snippet sections()}
	<Collapsible title={t('room.map.title')} storageKey={MAP} group={GROUP} level={3}>
		<PaneRoomMap {grimoire} onEdit={editMap} />
	</Collapsible>
	{#if gameId}
		{#each settingsGroups() as { value, label } (value)}
			<Collapsible title={label} storageKey="session-{value}" group={GROUP} level={3}>
				<div class="settings" data-testid="session-{value}">
					<GameSettingsGroup {gameId} group={value} />
				</div>
			</Collapsible>
		{/each}
	{/if}
	<!-- The room players join, while this device is connected to it. -->
	{#if host.status === 'open' || (ended && host.code)}
		<Collapsible
			title={t('room.session.online')}
			storageKey="session-online"
			group={GROUP}
			level={3}
		>
			<div class="online">{@render online()}</div>
		</Collapsible>
	{/if}
{/snippet}

{#snippet online()}
	<!-- Back to the Room with everyone, to talk and choose the next game (Trevor, 2026-12-22). -->
	{#if ended && host.code}
		<Button
			variant="quiet"
			icon="room"
			data-testid="menu-room"
			onclick={() => act(() => void goto(resolve('/room')))}
		>
			{t('room.lobby.title')}
		</Button>
	{/if}
	{#if host.status === 'open'}
		<Button
			variant="quiet"
			icon="transfer"
			data-testid="menu-transfer"
			onclick={() => act(() => void openTransfer())}
		>
			{t('room.transfer.button')}
		</Button>
		{#if host.code}<SwitchPlace code={host.code} />{/if}
		<!-- The room's place in Public games (lobbies step 1). -->
		<Button
			variant="quiet"
			icon="players"
			data-testid="menu-public-listing"
			onclick={() => act(() => (sessionDialogs.listing = true))}
		>
			{t('public-games.listing')}
		</Button>
	{/if}
	<!-- At any time, not only once the game has ended (Trevor, 2026-12-24: "Needs to be a way to
	     close a room from session"); the game goes on here without it. -->
	{#if host.code}
		<Button
			variant="danger"
			icon="close"
			onclick={() => act(() => (sessionDialogs.closeRoom = true))}
		>
			{t('room.closeRoom')}
		</Button>
	{/if}
{/snippet}

<style>
	.session {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-height: 0;
	}
	.scroll {
		flex: 1;
		min-height: 0;
		padding-inline: var(--pane-gutter, 0rem);
		padding-block-end: var(--space-3);
		overflow-y: auto;
		overscroll-behavior: contain;
	}
	.now {
		display: grid;
		gap: var(--space-2);
		padding-block-end: var(--space-2);
	}
	/* Two short buttons to a row; one on its own takes the whole row. */
	.pair {
		display: grid;
		grid-auto-columns: 1fr;
		grid-auto-flow: column;
		gap: var(--space-2);
	}
	.sections {
		border-top: 1px solid var(--border);
	}
	/* The section's name is the gold one; the rows it holds are in plain ink. */
	.settings {
		--heading: var(--on-surface);
		padding-block-end: var(--space-2);
	}
	.online {
		display: grid;
		gap: var(--space-2);
		padding-block-end: var(--space-3);
	}
	.feedback {
		border-top: 1px solid var(--border);
	}
	.heading {
		margin: 0 0 var(--space-2);
		font-family: var(--font-control);
		font-size: 1rem;
		color: var(--heading);
	}
	.end {
		display: grid;
		flex: 1;
	}
	.spacer {
		flex: 1;
	}
</style>
