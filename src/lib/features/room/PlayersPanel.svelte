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
	import type { CameraReportView } from '#lib/core/sync/room-voice-moderation.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import Collapsible from '#lib/ui/primitives/Collapsible.svelte';
	import PlanMarkPill from '#lib/ui/seating/PlanMarkPill.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import { roomHost } from './host.svelte.ts';
	import { removeFromRoom } from './host-seating.ts';
	import { roomTransfer } from './room-transfer.svelte.ts';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import PlayerDisc, { type Phone } from './PlayerDisc.svelte';
	import RemovedPlayers from './RemovedPlayers.svelte';
	import TownsSection from './TownsSection.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import Menu, { type MenuEntry } from '#lib/ui/primitives/Menu.svelte';
	import WaitingSection from '#lib/features/waiting-room/WaitingSection.svelte';
	import GiveSeatDialog from './GiveSeatDialog.svelte';
	import GrimViewDialogs from './GrimViewDialogs.svelte';
	import PutOutDialog from './PutOutDialog.svelte';
	import { tablePlayers, tableSpectators, type TableEntry } from './table-entries.ts';
	import StorytellersSection from './storytellers/StorytellersSection.svelte';
	import ShowRolesButton from './ShowRolesButton.svelte';
	import { gameCallOf } from '#lib/features/voice/game-call.svelte.ts';
	import TalksSection from '#lib/features/voice/talks/TalksSection.svelte';
	import { callEntries } from '#lib/features/voice/moderation/call-entries.ts';
	import CallOutList from '#lib/features/voice/moderation/CallOutList.svelte';
	import CameraReportDialog from '#lib/features/voice/moderation/CameraReportDialog.svelte';

	/**
	 * Players (Trevor, 2026-10-29: "player management shouldn't be under share"): every seat,
	 * phone or not, then the phones with no seat. One line each (Trevor, 2026-11-01, "D"): the
	 * seat and phone in one disc, which opens their profile, name and character, and a ⋯ with all
	 * that can be done about them (Trevor, 2026-12-24: "deal with players, kick from room, etc,
	 * from players menu"). Grim view and Make Storyteller are last in it, being rarely wanted.
	 * One column of pill sections, as the rest of the pane (Trevor, 2026-11-17, "A"): Players,
	 * with Show's eye on its pill, and Spectators. Their messages are on Chat (Trevor,
	 * 2026-12-24: "Players screen doesn't need access to chat"), their notes on Notes and Player
	 * feedback in Session once the game is over. Share is shown to players, so nothing here is on
	 * it.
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
	/** This one's camera and shared screen that players reported, for the Storyteller's verdict. */
	const reportsOf = (memberId: string): CameraReportView[] =>
		call?.moderation.reports?.filter((r) => r.memberId === memberId) ?? [];
	/** The reported camera or screen open to judge. */
	let judging = $state<Pick<CameraReportView, 'memberId' | 'screen'>>();
	const callOut = $derived(call?.moderation.all?.removed ?? []);
	const callName = (memberId: string) => call?.names[memberId] ?? t('room.scriptVote.unnamed');

	const pictureOf = (m: RoomMember) => host.memberPicture(m);

	// ── Give a seat: the spectator being seated, while its seat list is open ──
	let giving = $state<{ member: RoomMember; name: PlayerName }>();

	let putOut = $state<PutOutDialog>();
	let grimView = $state<GrimViewDialogs>();

	// ── Make Storyteller: the room and its game go to their phone once they accept there ──
	let making = $state<{ memberId: string; name: PlayerName }>();
	let confirmMake = $state(false);
	async function make() {
		if (!making) return;
		const sent = await roomTransfer().handTo(making.memberId);
		toast(sent ? t('room.lobby.askedThem') : t('room.transfer.failed'));
	}

	const viewOnly = $derived(game.viewOnly);

	// eslint-disable-next-line grim/names-as-badges -- the menu's accessible name, never shown
	const menuLabel = ({ name }: Entry): string => t('room.lobby.more', { name });
	/** What can be done about the person on this device, the rarest last. */
	function actions({ name }: Entry, member: RoomMember): MenuEntry[] {
		const id = member.memberId;
		return [
			// A spectator is seated from here, in any phase (Trevor, 2026-11-06, "Give a seat").
			...(member.seatId
				? []
				: [
						{
							value: 'give-seat',
							icon: 'arrange' as const,
							label: t('room.giveSeat'),
							onSelect: () => (giving = { member, name })
						}
					]),
			// Judged with the camera live: Let it stand, or Turn off.
			...reportsOf(id).map((report) => ({
				value: report.screen ? 'screen-report' : 'camera-report',
				icon: 'reportCamera' as const,
				label: t(report.screen ? 'voice.screen.title' : 'voice.report.title'),
				count: report.count,
				onSelect: () => (judging = report)
			})),
			...callEntries(call, id),
			...(putOut?.entries(id, name) ?? []),
			...(grimView?.entries(id, name) ?? []).map((entry, at) => ({ ...entry, divider: !at })),
			// Hands them the game to run (Trevor, 2026-12-22: "someone can become" the Storyteller);
			// their device asks them first. Several run it: no one's to give (Storytellers adds them).
			...(host.storytellers.together
				? []
				: [
						{
							value: 'make-storyteller',
							icon: 'transfer' as const,
							label: t('room.lobby.make'),
							disabled: !host.isHere(id),
							onSelect: () => {
								making = { memberId: id, name };
								confirmMake = true;
							}
						}
					])
		];
	}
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

{#snippet row(entry: Entry)}
	{@const { member } = entry}
	<li data-testid="room-player" data-seat={entry.seatId}>
		{#if member}<SeatAvatarButton
				name={entry.name}
				avatar={member.avatar ?? 'initials'}
				picture={pictureOf(member)}
				frame={member.frame}
				flags={member.flags}
				mark={member.mark}
				words={wordsOf(member)}
				friend={host.code && entry.seatId ? { code: host.code, seatId: entry.seatId } : undefined}
				state={where(entry)}>{@render disc(entry)}</SeatAvatarButton
			>{:else}<span class="disc">{@render disc(entry)}</span>{/if}
		<span class="who">
			{@render nameAndCharacter(entry)}
			<PlanMarkPill mark={member?.mark} />
			{#if !entry.seatId}<span class="muted">{t('room.noSeat')}</span>{/if}
		</span>
		{#if member}
			{@const reports = reportsOf(member.memberId).reduce((sum, { count }) => sum + count, 0)}
			{#if host.grimoire.viewers.includes(member.memberId)}<span
					class="mark"
					role="img"
					aria-label={t('room.watch.has')}
					title={t('room.watch.has')}
					data-testid="has-grim-view"><Icon name="show" /></span
				>{/if}
			{#if reports}<CountBadge count={reports} warn testid="room-player-waiting" />{/if}
			{#if host.code && !viewOnly}<Menu
					label={menuLabel(entry)}
					items={actions(entry, member)}
				/>{/if}
		{/if}
	</li>
{/snippet}

{#snippet show()}<ShowRolesButton {game} />{/snippet}

<div class="players-room" {@attach moreGlow} data-testid="players-room">
	<!-- Who waits to come in, above everyone who is (Trevor, 2026-12-23). -->
	{#if host.code && !viewOnly}<WaitingSection />{/if}
	<!-- Who runs the game (plan M237, mockup 06). -->
	{#if host.code && !viewOnly}<StorytellersSection {game} />{/if}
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
			<ul class="list" aria-label={t('room.players.title')}>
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
<PutOutDialog
	bind:this={putOut}
	onConfirm={(id, block) => void removeFromRoom(host, game, id, block)}
/>
<GrimViewDialogs bind:this={grimView} />
<CameraReportDialog {call} nameOf={callName} bind:judging />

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
	/* Rows with dividers, not cards (Trevor): disc, name and character, marks, then the ⋯. */
	.list > li {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		min-height: calc(var(--tap-target) + var(--space-1));
		border-bottom: 1px solid var(--border);
	}
	/* As wide as the button a player's device makes of it, so every name starts in line. */
	.disc {
		display: grid;
		flex: none;
		place-items: center;
		width: var(--tap-target);
	}
	.who {
		display: flex;
		flex: 1;
		align-items: center;
		gap: var(--space-2);
		min-width: 0;
	}
	.mark {
		display: grid;
		flex: none;
		color: var(--on-surface-muted);
	}
</style>
