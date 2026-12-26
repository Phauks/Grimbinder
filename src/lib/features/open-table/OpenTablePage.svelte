<script lang="ts">
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import type { TableAct } from '#lib/core/open-table/acts.ts';
	import { onTable } from '#lib/core/open-table/pieces.ts';
	import { normaliseRoomCode } from '#lib/core/sync/room-code.ts';
	import { roomBefore } from '#lib/features/lobby/room-before.svelte.ts';
	import RoomNaming from '#lib/features/lobby/RoomNaming.svelte';
	import RoomPeople from '#lib/features/lobby/RoomPeople.svelte';
	import RoomSession from '#lib/features/lobby/RoomSession.svelte';
	import { roomPlace } from '#lib/features/room/party-route.ts';
	import TableGameScreen from '#lib/features/table-game/TableGameScreen.svelte';
	import GameCallSound from '#lib/features/voice/GameCallSound.svelte';
	import GuestWaitingRoom from '#lib/features/waiting-room/GuestWaitingRoom.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import AddPieceSheet from './AddPieceSheet.svelte';
	import PieceActions from './PieceActions.svelte';
	import { pieceName } from './piece-words.ts';
	import { SurfaceView } from './surface-view.svelte.ts';
	import { TableLink } from './table-link.svelte.ts';
	import TableLog from './TableLog.svelte';
	import TableStrip from './TableStrip.svelte';
	import TableSurface from './TableSurface.svelte';

	/**
	 * The open table (plan M204; Trevor, 2026-12-26, picked "A Table fills the screen"): cards,
	 * tokens and boards everyone in the room moves by hand, for a game the app doesn't play. It
	 * stands in the Room, on the device that runs it at `/table`; everyone else comes with the
	 * room's code in the hash, and goes back to the Room when it is put away.
	 */
	const joined = $derived(normaliseRoomCode(page.url.hash.slice(1)) ?? undefined);
	const room = roomBefore(() => joined);
	const view = new SurfaceView();

	let naming = $state(false);
	let adding = $state(false);
	let puttingAway = $state(false);
	let chosen = $state<string>();
	let sheet = $state(false);

	const player = $derived(room.player);
	const online = $derived(player?.status === 'open');
	const tableId = $derived(player?.view?.lobby?.open ? player.view.lobby.table : undefined);

	let table = $state.raw<TableLink>();
	$effect(() => {
		if (!player) return;
		const link = new TableLink(player);
		table = link;
		return () => {
			link.stop();
			table = undefined;
		};
	});
	// The whole of it on coming here, for another table, and when the connection is back.
	$effect(() => {
		if (online && tableId) table?.load();
	});

	// The device that runs the room puts the table in it, or with no room at all opens one.
	if (untrack(() => !joined && room.place === 'person')) room.setPlace('phones');
	let put = false;
	const lobby = $derived(room.host.lobby);
	$effect(() => {
		if (joined && !room.hosting) return;
		if (room.host.status !== 'open') return;
		if (room.playing) return void goto(resolve('/room'), { replaceState: true });
		if (!lobby?.open) return;
		if (lobby.table) put = true;
		else if (put) void goto(resolve('/room'), { replaceState: true });
		else {
			put = true;
			room.host.send({ type: 'lobby-table', table: crypto.randomUUID() });
		}
	});
	// Everyone else goes where the room is, once the table is put away or a game starts.
	$effect(() => {
		const seen = player?.view;
		const { code } = room;
		if (!joined || room.hosting || !code || !seen || tableId || !online) return;
		let moved = false;
		void roomPlace(seen, code).then((to) => {
			// eslint-disable-next-line svelte/no-navigation-without-resolve -- roomPlace resolves it
			if (!moved) void goto(to, { replaceState: true });
		});
		return () => (moved = true);
	});

	const piece = $derived(chosen === undefined ? undefined : table?.pieces?.get(chosen));
	const named = $derived(!!player?.view?.me.name);
	const disabled = $derived(!online || !table?.pieces || !named);

	/** Beside a wide table the pane shows the piece; on a phone a sheet does. */
	function choose(id: string | undefined, beside: boolean) {
		chosen = id;
		sheet = id !== undefined && !beside;
	}
	/** New pieces go in the middle of what this person is looking at. */
	function add(what: Omit<Extract<TableAct, { do: 'add' }>, 'do' | 'x' | 'y'>) {
		const { x, y } = view.at(view.width / 2, view.height / 2);
		table?.act({ do: 'add', ...what, ...onTable(x, y) });
	}
	const status = $derived.by(() => {
		if (room.host.problem && !room.code) return t('room.openFailed');
		return online ? t('open-table.status', { count: room.people.length }) : t('room.connecting');
	});
</script>

{#snippet board(beside: boolean)}
	<TableStrip people={room.people} code={room.code} acting={table?.acting} />
	{#if table}<TableSurface
			{table}
			{view}
			{chosen}
			onchoose={(id) => choose(id, beside)}
			offline={disabled}
		/>{/if}
{/snippet}
{#snippet tools()}
	<IconButton
		icon="undo"
		label={t('open-table.undo')}
		disabled={disabled || !table?.log.length}
		onclick={() => table?.act({ do: 'undo' })}
		data-testid="open-table-undo"
	/>
	<IconButton icon="fullScreen" label={t('open-table.fit')} onclick={() => view.fit()} />
	<IconButton
		icon="add"
		label={t('open-table.add')}
		{disabled}
		onclick={() => (adding = true)}
		data-testid="open-table-add"
	/>
{/snippet}
{#snippet turn()}
	{#if piece}<PieceActions {piece} {disabled} onact={(act) => table?.act(act)} />{:else}<NoneState
			icon="deal"
			text={t('open-table.choose')}
			fill
		/>{/if}
{/snippet}
{#snippet log()}<TableLog log={table?.log ?? []} />{/snippet}
{#snippet people()}<RoomPeople {room} onRename={() => (naming = true)} />{/snippet}
{#snippet session()}
	<RoomSession {room}>
		<Button icon="room" href={resolve('/room')}>{t('open-table.back')}</Button>
		<Button variant="quiet" disabled={!online} onclick={() => (puttingAway = true)}
			>{t('open-table.putAway')}</Button
		>
	</RoomSession>
{/snippet}

<GameCallSound />
{#if room.code && player?.waiting}
	<GuestWaitingRoom code={room.code} waiting={player.waiting} onRename={() => (naming = true)} />
{:else}
	<TableGameScreen
		name={t('open-table.title')}
		{status}
		phase="table"
		seats={[]}
		{board}
		{tools}
		{turn}
		turnView={{ label: t('open-table.piece'), icon: 'deal' }}
		views={[{ value: 'log', label: t('open-table.log'), icon: 'history', content: log }]}
		{people}
		{session}
		testid="open-table"
	/>
{/if}

<AddPieceSheet bind:open={adding} onadd={add} />
{#if piece}<BottomSheet bind:open={sheet} title={pieceName(piece)}
		><PieceActions {piece} titled {disabled} onact={(act) => table?.act(act)} /></BottomSheet
	>{/if}
<RoomNaming {room} bind:open={naming} />
<ConfirmDialog
	bind:open={puttingAway}
	title={t('open-table.putAwayTitle')}
	description={t('open-table.putAwayText')}
	danger
	onConfirm={() => room.host.send({ type: 'lobby-table', table: null })}
/>
