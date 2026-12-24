<script lang="ts">
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { seatsInOrder, type SeatId } from '#lib/core/model/index.ts';
	import type { RoomMember } from '#lib/core/sync/room.ts';
	import type { PlayerName } from '#lib/core/data/index.ts';
	import type { Command } from '#lib/core/engine/index.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import type { OpenGame } from '#lib/features/game/session.svelte.ts';
	import SeatAvatarButton from '#lib/features/player/SeatAvatarButton.svelte';
	import { wordsOf } from '#lib/core/sync/room-look.ts';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import Collapsible from '#lib/ui/primitives/Collapsible.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import { roomHost } from './host.svelte.ts';
	import { removeFromRoom } from './host-seating.ts';
	import { roomTransfer } from './room-transfer.svelte.ts';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { playersDialog } from './players-dialog.svelte.ts';
	import PlayerDisc, { type Phone } from './PlayerDisc.svelte';
	import RemovedPlayers from './RemovedPlayers.svelte';
	import TownsSection from './TownsSection.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import WaitingSection from '#lib/features/waiting-room/WaitingSection.svelte';
	import GiveSeatDialog from './GiveSeatDialog.svelte';
	import GrimViewSwitch from './GrimViewSwitch.svelte';
	import { tablePlayers, tableSpectators, type TableEntry } from './table-entries.ts';
	import ShowRolesButton from './ShowRolesButton.svelte';
	import { gameCallOf } from '#lib/features/voice/game-call.svelte.ts';
	import HandMark from '#lib/features/voice/HandMark.svelte';
	import TalksSection from '#lib/features/voice/talks/TalksSection.svelte';
	import CallModerationMenu from '#lib/features/voice/moderation/CallModerationMenu.svelte';
	import CallOutList from '#lib/features/voice/moderation/CallOutList.svelte';
	import CameraReports from '#lib/features/voice/moderation/CameraReports.svelte';

	/**
	 * Players (Trevor, 2026-10-29: "player management shouldn't be under share"): every seat,
	 * phone or not, then the phones with no seat. One line each (Trevor, 2026-11-01, "D"): the
	 * seat and phone in one disc, name and character, and what waits from them. One column of
	 * pill sections, as the rest of the pane (Trevor, 2026-11-17, "A"): Players, with Show's eye
	 * on its pill, and Spectators. Each player's row opens beneath it to their controls and
	 * messages (Trevor, 2026-11-19: "Turn player players into just messages"); their notes are
	 * on Notes and Player feedback in Session once the game is over. Share is shown to players,
	 * so nothing here is on it.
	 */
	interface Props {
		game: OpenGame;
		/** How a note is saved: the board's, with its toasts, or the game's own. */
		run?: (command: Command) => boolean;
	}

	let { game, run = (command) => game.run(command).ok }: Props = $props();

	const host = roomHost();
	$effect(() => host.attach(game));

	const seats = $derived(seatsInOrder(game.game));
	/** 1-based seat number, or none. */
	const seatIndex = (seatId?: SeatId) => seats.findIndex((s) => s.seatId === seatId) + 1;

	type Entry = TableEntry;
	// A row's title names it for Collapsible only; its label shows the name as a badge.
	// eslint-disable-next-line grim/names-as-badges -- never shown, the label replaces it
	const titleOf = (entry: TableEntry): string => entry.name;
	const players = $derived(tablePlayers(game, host));
	// Spectators, in their own section (Trevor, 2026-11-03).
	const spectators = $derived(tableSpectators(host));

	const phoneOf = (entry: Entry): Phone =>
		!entry.member ? 'none' : host.isHere(entry.member.memberId) ? 'here' : 'away';
	const PHONE_TEXT = {
		here: 'room.players.here',
		away: 'room.players.away',
		none: 'room.players.noPhone'
	} as const;

	function where(entry: Entry): string {
		const n = seatIndex(entry.seatId);
		const seat = n ? t('common.seat', { number: n }) : t('room.noSeat');
		return t('room.players.where', { seat, state: t(PHONE_TEXT[phoneOf(entry)]) });
	}

	// ── The game's call: the Storyteller's moderation of it (Trevor, 2026-12-17: mockups OK'd;
	// 2026-12-18: "if not, continue"). Camera reports reach the Storyteller only, here. ──
	const gameCall = gameCallOf();
	const call = $derived(gameCall?.call);
	const cameraReported = (memberId: string) =>
		call?.moderation.reports?.some((r) => r.memberId === memberId) ?? false;
	const callOut = $derived(call?.moderation.all?.removed ?? []);
	const callName = (memberId: string) => call?.names[memberId] ?? t('room.scriptVote.unnamed');

	/**
	 * What waits from this player (the seat's mark on the board shows the same), with a reported
	 * camera, which waits for the Storyteller's verdict as a reported picture does.
	 */
	function waiting(memberId: string): { count: number; urgent: boolean } {
		const inbox = host.inbox.waitingFrom(memberId);
		return cameraReported(memberId) ? { count: inbox.count + 1, urgent: true } : inbox;
	}

	const pictureOf = (m: RoomMember) => host.memberPicture(m);

	// ── A player opened from the board: their seat's mark, while messages wait, opens their row. ──
	let openedKey = $state<string>();
	/** The list, to bring an opened player's row into view. */
	let list = $state<HTMLElement>();
	// Two frames on, once Players is laid out and the row has opened.
	$effect(() => {
		const seatId = playersDialog.player;
		if (seatId === undefined) return;
		playersDialog.player = undefined;
		openedKey = seatId;
		requestAnimationFrame(() =>
			requestAnimationFrame(() =>
				list
					?.querySelector(`[data-seat="${CSS.escape(seatId)}"]`)
					?.scrollIntoView({ block: 'nearest' })
			)
		);
	});

	// ── Give a seat: the spectator being seated, while its seat list is open ──
	let giving = $state<{ member: RoomMember; name: PlayerName }>();

	// ── Block (plan J37): this game only, and the Blocked list can let them back ──
	let removing = $state<{ memberId: string; name: PlayerName }>();
	let confirmRemove = $state(false);
	function remove() {
		if (!removing) return;
		removeFromRoom(host, game, removing.memberId);
	}

	// ── Make Storyteller: the room and its game go to their phone once they accept there ──
	let making = $state<{ memberId: string; name: PlayerName }>();
	let confirmMake = $state(false);
	async function make() {
		if (!making) return;
		const sent = await roomTransfer().handTo(making.memberId);
		toast(sent ? t('room.lobby.askedThem') : t('room.transfer.failed'));
	}

	const viewOnly = $derived(game.viewOnly);
</script>

{#snippet nameAndCharacter(entry: Entry)}
	{@const seat = entry.seatId && game.game.seats[entry.seatId]}
	{#if seat && seat.characterId}<CharacterPiece
			template="badge"
			characterId={seat.characterId}
			character={game.characters.get(seat.characterId)}
			alignment={seat.alignment}
			playerName={entry.name}
			interactive={false}
		/>{:else}<PlayerBadge name={entry.name} />{/if}
{/snippet}

{#snippet disc(entry: Entry)}
	<PlayerDisc
		name={entry.name}
		seat={seatIndex(entry.seatId) || undefined}
		phone={phoneOf(entry)}
		avatar={entry.member?.avatar}
		picture={entry.member && pictureOf(entry.member)}
	/>
{/snippet}

<!-- One row a player, which opens beneath it (Trevor, 2026-11-18: "appear beneath the
     individual as a collapsible list"). -->
{#snippet row(entry: Entry)}
	{@const wait = entry.inboxId ? waiting(entry.inboxId) : { count: 0, urgent: false }}
	<li data-testid="room-player" data-seat={entry.seatId}>
		<Collapsible
			title={titleOf(entry)}
			level={3}
			pinned={false}
			defaultOpen={openedKey === entry.key}
			lazy
		>
			{#snippet label()}<span class="line">
					{@render disc(entry)}
					<span class="who">
						{@render nameAndCharacter(entry)}
						{#if !entry.seatId}<span class="muted">{t('room.noSeat')}</span>{/if}
					</span>
					{#if entry.member}<HandMark who={entry.member.memberId} />{/if}
					<!-- A fixed slot, so rows line up and never shift as messages come and go. -->
					<span class="slot waiting">
						{#if wait.count}<CountBadge
								count={wait.count}
								warn={wait.urgent}
								testid="room-player-waiting"
							/>{/if}
					</span>
				</span>{/snippet}
			{@render details(entry)}
		</Collapsible>
	</li>
{/snippet}

{#snippet show()}<ShowRolesButton {game} />{/snippet}

<div class="players-room" {@attach moreGlow} data-testid="players-room">
	<!-- Who waits to come in, above everyone who is (Trevor, 2026-12-23). -->
	{#if host.code && !viewOnly}<WaitingSection />{/if}
	<!-- Pill sections, as the rest of the pane (Trevor, 2026-11-17); a closed one counts what
	     it holds (Trevor, 2026-11-01). -->
	<Collapsible
		title={t('room.players.title')}
		storageKey="players-list"
		pinned={false}
		count={players.length}
		aside={show}
	>
		{#if players.length === 0}
			<NoneState icon="players" text={t('none.players')} />
		{:else}
			<ul class="list" aria-label={t('room.players.title')} bind:this={list}>
				{#each players as entry (entry.key)}{@render row(entry)}{/each}
			</ul>
		{/if}
	</Collapsible>
	<!-- Private talks (Trevor, 2026-12-22): kept in place, empty, while the call is on. -->
	{#if call?.on}<TalksSection {call} />{/if}
	<!-- Spectators (Trevor, 2026-11-03): phones with no seat. Whether they may message is in
	     Game settings (Trevor, 2026-11-16). -->
	<Collapsible
		title={t('room.spectators')}
		storageKey="players-spectators"
		pinned={false}
		count={spectators.length}
	>
		<div data-testid="room-spectators">
			{#if spectators.length === 0}
				<NoneState icon="watchers" text={t('none.spectators')} />
			{:else}
				<ul class="list" aria-label={t('room.spectators')}>
					{#each spectators as entry (entry.key)}{@render row(entry)}{/each}
				</ul>
			{/if}
		</div>
	</Collapsible>
	<!-- Public Town displays (Trevor, 2026-12-18), while the room is open. -->
	{#if host.code}<TownsSection />{/if}
	{#if host.code}<RemovedPlayers />{/if}
	<!-- Out of the call (Trevor, 2026-12-17, mockups OK'd): last, and only while someone is, so
	     it shifts nothing above. They stay in the game; Let back in returns them to the call. -->
	{#if call && callOut.length > 0}
		<Collapsible
			title={t('voice.moderation.out')}
			storageKey="players-call-out"
			pinned={false}
			count={callOut.length}
		>
			<CallOutList {call} nameOf={callName} />
		</Collapsible>
	{/if}
</div>

<!-- Inside a player's row: where they are, their controls, then their messages. -->
{#snippet details(entry: Entry)}
	<div class="details" data-testid="room-player-sheet" data-seat={entry.seatId}>
		<header class="head">
			{#if entry.member}<SeatAvatarButton
					name={entry.name}
					avatar={entry.member.avatar ?? 'initials'}
					picture={pictureOf(entry.member)}
					frame={entry.member.frame}
					flags={entry.member.flags}
					words={wordsOf(entry.member)}
					friend={host.code && entry.seatId ? { code: host.code, seatId: entry.seatId } : undefined}
				/>{/if}
			<span class="muted where" data-testid="room-player-where">{where(entry)}</span>
			<!-- Their place in the call: mute, camera off, out of the call (the ⋯ of the mockups). -->
			{#if call?.on && entry.member && !viewOnly}<CallModerationMenu
					{call}
					member={entry.member.memberId}
					name={titleOf(entry)}
				/>{/if}
			<!-- A red trash, asking first (Trevor's UI rules). -->
			{#if entry.member && host.code && !viewOnly}
				{@const memberId = entry.member.memberId}
				{@const name = entry.name}
				<DeleteButton
					label={t('room.players.remove')}
					data-testid="room-player-remove"
					onclick={() => {
						removing = { memberId, name };
						confirmRemove = true;
					}}
				/>
			{/if}
		</header>
		<!-- A spectator is seated from here, in any phase (Trevor, 2026-11-06, "Give a seat"). -->
		{#if entry.member && !entry.seatId && host.code && !viewOnly}
			{@const member = entry.member}
			{@const name = entry.name}
			<Button icon="arrange" data-testid="give-seat" onclick={() => (giving = { member, name })}
				>{t('room.giveSeat')}</Button
			>
		{/if}
		<!-- Grim view, under Give a seat (Trevor, 2026-11-16, option A). -->
		{#if entry.member && host.code}<GrimViewSwitch
				memberId={entry.member.memberId}
				name={entry.name}
				disabled={viewOnly}
			/>{/if}
		<!-- Hands them the game to run (Trevor, 2026-12-22: "someone can become" the Storyteller);
		     their phone asks them first. -->
		{#if entry.member && host.code && !viewOnly}
			{@const memberId = entry.member.memberId}
			{@const name = entry.name}
			<Button
				icon="transfer"
				data-testid="make-storyteller"
				disabled={!host.isHere(memberId)}
				onclick={() => {
					making = { memberId, name };
					confirmMake = true;
				}}>{t('room.lobby.make')}</Button
			>
		{/if}
		<!-- Their messages and reported picture are in their chat with the Storyteller (Trevor,
		     2026-12-17: chat takes over messaging, "Yes, as a two-way chat"). -->
		{#if entry.inboxId && host.code}
			{@const memberId = entry.inboxId}
			<Button
				icon="messages"
				data-testid="player-chat"
				onclick={() => playersDialog.showChat(memberId)}>{t('voice.chat.title')}</Button
			>
		{/if}
		<!-- A camera other players reported, judged here with it live (Let it stand or Turn off). -->
		{#if call && entry.member && cameraReported(entry.member.memberId)}<CameraReports
				{call}
				nameOf={callName}
				member={entry.member.memberId}
			/>{/if}
	</div>
{/snippet}

{#if giving}<GiveSeatDialog
		bind:open={
			() => !!giving,
			(on) => {
				if (!on) giving = undefined;
			}
		}
		{game}
		member={giving.member}
		name={giving.name}
		{run}
	/>{/if}

<ConfirmDialog
	bind:open={confirmMake}
	title={t('room.lobby.make')}
	description={t('room.lobby.makeInGame')}
	onConfirm={() => void make()}
>
	{#if making}<PlayerBadge name={making.name} />{/if}
</ConfirmDialog>
<ConfirmDialog
	bind:open={confirmRemove}
	title={t('room.players.removeConfirm')}
	danger
	onConfirm={remove}
>
	{#if removing}<PlayerBadge name={removing.name} />{/if}
	<p>{t('room.players.removeBody')}</p>
</ConfirmDialog>

<style>
	/* One column that scrolls as a whole, its sections one under another (Trevor, 2026-11-17). */
	.players-room {
		display: grid;
		flex: 1;
		/* The bands space themselves (Collapsible), as every pane's sections do (Trevor,
		   2026-11-18). */
		gap: 0;
		align-content: start;
		min-height: 0;
		overflow-y: auto;
		/* Room kept for the scrollbar, so nothing moves as it comes and goes (Trevor, 2026-11-17). */
		scrollbar-gutter: stable;
		overscroll-behavior: contain;
		/* The pane's side inset inside this scroll box, so its scrollbar is flush (the pane's). */
		padding: 0 var(--pane-gutter, 0rem) var(--space-3);
	}
	.muted {
		margin: 0;
		color: var(--on-surface-muted);
		font-size: 0.95rem;
		white-space: nowrap;
	}
	.list {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	/* Rows with dividers, not cards (Trevor). */
	.list > li {
		border-bottom: 1px solid var(--border);
	}
	/* A row's header: disc, name and character, then what waits from them. */
	.line {
		display: flex;
		flex: 1;
		align-items: center;
		gap: var(--space-2);
		min-width: 0;
		padding-block: calc(0.25 * var(--u));
	}
	.who {
		display: flex;
		flex: 1;
		align-items: center;
		gap: var(--space-2);
		min-width: 0;
	}
	.slot {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex: none;
		width: 1.9em;
		color: var(--on-surface-muted);
	}
	/* Indented under the row's caret, so it reads as that player's. */
	.details {
		display: grid;
		padding-inline-start: var(--space-4);
		gap: var(--space-2);
		align-content: start;
	}
	.head {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}
	.where {
		flex: 1;
		min-width: 0;
	}
</style>
