<script lang="ts">
	import { goto, replaceState } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { formatRoomCode, normaliseRoomCode } from '#lib/core/sync/room-code.ts';
	import { roomImagePath } from '#lib/core/sync/room-images.ts';
	import { skipDropped } from '#lib/features/modes/new-game-draft.ts';
	import { tableGame } from '#lib/features/modes/table-games.ts';
	import TableGameScreen, { type TableSeat } from '#lib/features/table-game/TableGameScreen.svelte';
	import GameCallSound from '#lib/features/voice/GameCallSound.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import SharePanel from '#lib/ui/share/SharePanel.svelte';
	import { roomJoinLink } from '#lib/features/room/join-link.ts';
	import { roomPlace } from '#lib/features/room/party-route.ts';
	import { playerName } from '#lib/features/room/player.svelte.ts';
	import PlayerNameDialog from '#lib/features/room/PlayerNameDialog.svelte';
	import ScriptBallot from '#lib/features/room/ScriptBallot.svelte';
	import ChooseGameDialog from './ChooseGameDialog.svelte';
	import RoomJoinCode from './RoomJoinCode.svelte';
	import RoomPeople from './RoomPeople.svelte';
	import RoomSession from './RoomSession.svelte';
	import RoomSetupRows from './RoomSetupRows.svelte';
	import GuestWaitingRoom from '#lib/features/waiting-room/GuestWaitingRoom.svelte';
	import { roomBefore } from './room-before.svelte.ts';

	/**
	 * The Room (Trevor, 2026-12-22): people gather in it, see and hear each other, and one of
	 * them may become the Storyteller, before any game is chosen. It is a game screen like every
	 * other ("Room should start as a full game room. Like how storyteller sees it"): the people
	 * round the table with their faces, the code to join in its middle, and the pane. New game
	 * opens it on this device's own room; a phone that joins comes with the code in the hash,
	 * and goes on to the game when one starts.
	 */
	const joined = $derived(normaliseRoomCode(page.url.hash.slice(1)) ?? undefined);
	const room = roomBefore(() => joined);

	skipDropped();
	/** Back from the setup of a game chosen here opens New game again, as it was (2026-12-23). */
	let choosing = $state(!!page.state.back);
	let voting = $state(false);
	let becoming = $state(false);
	let sharing = $state(false);
	let naming = $state(false);

	// Someone else took over this device's room: it stays in it as one of the people there.
	$effect(() => {
		const passed = room.host.passed;
		if (!passed || joined === passed) return;
		// The code rides in the hash, which never reaches the server; the path is resolved.
		// eslint-disable-next-line svelte/no-navigation-without-resolve
		void goto(`${resolve('/room')}#${passed}`, { replaceState: true });
	});
	// A phone goes where the room is: its game, or Join game, which says why, once it is closed.
	const status = $derived(room.player?.status);
	$effect(() => {
		const { code, player } = room;
		if (!code || !joined || room.hosting || !player) return;
		if (status === 'refused' || status === 'closed') {
			void goto(resolve('/join/[code]', { code }), { replaceState: true });
			return;
		}
		const view = player.view;
		if (!view || (view.lobby?.open && !view.party)) return;
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- roomPlace resolves it
		void goto(roomPlace(view, code), { replaceState: true });
	});
	// Everyone here has a name; a device with none kept is asked for it once.
	let askedName = false;
	$effect(() => {
		const here = room.player?.view ?? room.player?.waiting;
		if (askedName || !here || here.me.name || playerName.current) return;
		askedName = true;
		naming = true;
	});

	// The game Back dropped is still the room's until everyone is brought back here.
	let putBack = !page.state.back;
	$effect(() => {
		if (putBack || !room.playing || room.host.status !== 'open') return;
		putBack = true;
		room.putAway();
	});
	// Closed, or another game chosen later, it starts afresh.
	$effect(() => {
		if (!choosing && page.state.back) replaceState('', {});
	});

	const online = $derived(room.place === 'online');
	const seats = $derived(
		room.people.map((person): TableSeat => ({
			seat: person.id,
			name: person.name,
			// At one table the seats are only numbered; apart, each shows who it is.
			...(online && {
				avatar: person.avatar ?? 'initials',
				...(person.picture && room.code
					? { picture: roomImagePath(room.code, person.picture) }
					: {})
			}),
			marks:
				person.id === room.storyteller ? [{ text: t('room.lobby.storyteller'), kind: 'now' }] : []
		}))
	);
	/** The game on now, by name, on the device that runs the room. */
	const game = $derived.by(() => {
		if (!room.playing) return undefined;
		const kind = room.host.party?.kind;
		return (
			(kind && tableGame(kind)?.name) || room.player?.script?.meta?.name || t('room.lobby.gameOn')
		);
	});
	const line = $derived(
		room.place === 'person'
			? t('room.lobby.place.person')
			: room.host.problem && !room.code
				? t('room.openFailed')
				: status === 'open'
					? withWaiting(t('room.lobby.people', { count: room.people.length }))
					: t('room.connecting')
	);
	function withWaiting(people: string): string {
		const count = room.hosting ? room.host.waiting.people.length : 0;
		return count ? t('room.waiting.withRoom', { people, count }) : people;
	}
	const ballot = $derived(room.hosting ? undefined : room.player?.view?.scriptVote);
	let asked = $derived(room.asked);
</script>

<GameCallSound />
{#snippet tools()}
	<Button
		variant="quiet"
		icon="share"
		aria-label={t('room.share')}
		disabled={!room.code}
		onclick={() => (sharing = true)}><span class="tool-label">{t('room.share')}</span></Button
	>
{/snippet}
{#snippet centre(wide: boolean)}
	{#if room.place !== 'person'}<RoomJoinCode
			code={room.code}
			{wide}
			onShare={() => (sharing = true)}
		/>{/if}
{/snippet}
{#snippet turn()}
	{#if ballot && room.player}<ScriptBallot player={room.player} />{:else}
		<RoomSetupRows
			{room}
			{game}
			onChoose={() => (choosing = true)}
			onBecome={() => (becoming = true)}
		/>
	{/if}
{/snippet}
{#snippet people()}<RoomPeople {room} onRename={() => (naming = true)} />{/snippet}
{#snippet session()}<RoomSession {room} onVote={() => (voting = true)} />{/snippet}

{#if room.code && room.player?.waiting}
	<GuestWaitingRoom
		code={room.code}
		waiting={room.player.waiting}
		onRename={() => (naming = true)}
	/>
{:else}
	<TableGameScreen
		name={t('room.lobby.title')}
		status={line}
		phase={ballot ? 'vote' : 'waiting'}
		{seats}
		{centre}
		{turn}
		turnView={{ label: t('room.lobby.title'), icon: 'room' }}
		{people}
		{tools}
		{session}
		testid="room"
	/>
{/if}

<ChooseGameDialog {room} bind:open={choosing} bind:voting />
<PlayerNameDialog bind:open={naming} player={room.player} />
<ConfirmDialog
	bind:open={becoming}
	title={t('room.lobby.becomeTitle')}
	description={t('room.lobby.becomeText')}
	onConfirm={() => room.become()}
/>
<ConfirmDialog
	bind:open={asked}
	title={t('room.lobby.askedTitle')}
	description={t('room.lobby.becomeText')}
	closeButton={false}
	onConfirm={() => room.become()}
	onCancel={() => room.decline()}
/>
<Dialog bind:open={sharing} title={t('room.share')} shownToPlayers>
	<SharePanel
		url={room.code && roomJoinLink(room.code)}
		title={t('room.lobby.title')}
		qrLabel={t('room.qrLabel')}
		pending={t('room.openingRoom')}
		code={{ label: t('room.joinCode'), value: room.code && formatRoomCode(room.code) }}
		text={room.code && t('room.shareText', { code: formatRoomCode(room.code) })}
	/>
</Dialog>
