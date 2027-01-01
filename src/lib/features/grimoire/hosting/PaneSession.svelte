<script lang="ts">
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import type { Snippet } from 'svelte';
	import GameSettingsGroup from '#lib/features/game-settings/GameSettingsGroup.svelte';
	import {
		settingsGroups,
		type SettingsGroup
	} from '#lib/features/game-settings/settings-groups.ts';
	import PaneFooter from '#lib/ui/layout/PaneFooter.svelte';
	import ActionRow from '#lib/ui/primitives/ActionRow.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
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
	 * the pane, 2026-11-18). One list of rows, Game then Room (Trevor, 2027-01-01: "One list does
	 * look good"): each acts or opens its window, Close room is red, and End game is always in
	 * view at the foot. Public listing is in Call; the bag draw's settings are on Character
	 * selection and the draw. Items that can't be used now are left out, not greyed (Trevor,
	 * 2026-10-27). A spectator's Session has only Game info, as their ⋯ had (Trevor, 2026-11-15).
	 */
	interface Props {
		/** Game info is here only while the board's corner is hidden. */
		gameInfo: boolean;
		/** Start game was pressed. */
		started: boolean;
		/** An ended game offers Reopen and New game in place of End game. */
		ended: boolean;
		onGameInfo: () => void;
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
		started,
		ended,
		onGameInfo,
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
	const gameId = $derived(gameSettings.gameId);
	/** The settings window: which group it shows, kept while it closes. */
	let settingsOpen = $state(false);
	let group = $state<SettingsGroup>('day');
	const nameOf = (value: SettingsGroup) =>
		settingsGroups().find((g) => g.value === value)?.label ?? '';
	function openSettings(value: SettingsGroup) {
		group = value;
		settingsOpen = true;
	}
	/** Opens the transfer's codes, starting a transfer when none is open. */
	async function openTransfer() {
		const transfer = roomTransfer();
		if (!transfer.code && !(await transfer.start())) toast(t('room.transfer.failed'));
		else sessionDialogs.transfer = true;
	}
</script>

<div class="session" data-testid="pane-session">
	<div class="scroll" {@attach moreGlow}>
		{#if watching && !gameInfo}
			<NoneState icon="info" text={t('none.info')} fill />
		{:else}
			<section>
				<h3>{t('room.pane.game')}</h3>
				{#if !watching}{@render gameRows()}{/if}
				{#if gameInfo}<ActionRow
						icon="info"
						label="Game info"
						onclick={() => act(onGameInfo)}
					/>{/if}
			</section>
		{/if}
		{#if !watching}
			<section>
				<h3>{t('room.lobby.title')}</h3>
				{@render roomRows()}
			</section>
			{#if feedback}<div class="feedback">{@render feedback()}</div>{/if}
		{/if}
	</div>
	{#if !watching && !ended}
		<PaneFooter>
			<span class="end">
				<Button variant="danger" icon="close" onclick={() => onEnd && act(onEnd)}>End game</Button>
			</span>
		</PaneFooter>
	{/if}
</div>

{#if gameId && !watching}
	<Dialog bind:open={settingsOpen} title={nameOf(group)}>
		<div data-testid="session-settings">
			<GameSettingsGroup {gameId} {group} {started} />
		</div>
	</Dialog>
{/if}

<!-- What this moment needs is first: before Start game, or once the game has ended. -->
{#snippet gameRows()}
	{#if onCharacterSelection}
		<ActionRow
			icon="bag"
			label={t('setup.characterSelection')}
			onclick={() => act(onCharacterSelection)}
		/>
	{/if}
	{#if onLatePlayer}
		<ActionRow
			icon="latePlayer"
			label={t('late-player.button')}
			data-testid="menu-late-player"
			onclick={() => act(onLatePlayer)}
		/>
	{/if}
	<!-- New game takes End game's place once the game has ended (Trevor, 2026-10-26). -->
	{#if ended}
		{#if newGame}
			<ActionRow icon="add" label={t('setup.newGame')} onclick={() => act(() => newGame.begin())} />
		{/if}
		<ActionRow icon="undo" label="Reopen game" onclick={() => onReopen && act(onReopen)} />
	{/if}
	<ActionRow icon="fabled" label={t('modes.addRule')} onclick={() => act(onAddRule)} />
	{#if gameId}
		<ActionRow icon="day" label={nameOf('day')} onclick={() => openSettings('day')} />
	{/if}
{/snippet}

{#snippet roomRows()}
	<!-- Back to the Room with everyone, to talk and choose the next game (Trevor, 2026-12-22). -->
	{#if ended && host.code}
		<ActionRow
			icon="room"
			label={t('room.session.back')}
			data-testid="menu-room"
			onclick={() => act(() => void goto(resolve('/room')))}
		/>
	{/if}
	{#if gameId}
		<ActionRow
			icon="watchers"
			label={nameOf('room')}
			data-testid="menu-room-settings"
			onclick={() => openSettings('room')}
		/>
	{/if}
	{#if host.status === 'open'}
		<ActionRow
			icon="transfer"
			label={t('room.transfer.button')}
			data-testid="menu-transfer"
			disabled={host.storytellers.together}
			onclick={() => act(() => void openTransfer())}
		/>
		{#if host.code}<SwitchPlace code={host.code} row />{/if}
	{/if}
	<!-- At any time, not only once the game has ended (Trevor, 2026-12-24: "Needs to be a way to
	     close a room from session"); the game goes on here without it. Red, as End game is
	     (Trevor, 2027-01-01: "close room should still be denoted special"). -->
	{#if host.code && (ended || host.status === 'open')}
		<ActionRow
			icon="close"
			label={t('room.closeRoom')}
			danger
			onclick={() => act(() => (sessionDialogs.closeRoom = true))}
		/>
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
	section + section {
		margin-block-start: var(--space-4);
	}
	h3 {
		margin: 0;
		padding-block: var(--space-1);
		border-bottom: 1px solid var(--heading);
		color: var(--heading);
		font-size: var(--section-title-size);
		font-weight: 600;
	}
	.feedback {
		margin-block-start: var(--space-4);
		border-top: 1px solid var(--border);
	}
	.end {
		display: grid;
		flex: 1;
	}
</style>
