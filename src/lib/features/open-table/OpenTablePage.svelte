<script lang="ts">
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { canUndo, type TableAct } from '#lib/core/open-table/acts.ts';
	import {
		onTable,
		pileUnder,
		TABLE_SIZE,
		type OwnPiece,
		type PieceShape,
		type ShownPiece
	} from '#lib/core/open-table/pieces.ts';
	import { mayLook } from '#lib/core/open-table/pile-use.ts';
	import { deckFor } from '#lib/core/open-table/piles.ts';
	import { canRead, readableOn, type ReadGroup } from '#lib/core/open-table/readable.ts';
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
	import ActionList from '#lib/ui/primitives/ActionList.svelte';
	import ActionRow from '#lib/ui/primitives/ActionRow.svelte';
	import BackButton from '#lib/ui/primitives/BackButton.svelte';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import AddPieceSheet from './AddPieceSheet.svelte';
	import CardList from './CardList.svelte';
	import CardPeek from './CardPeek.svelte';
	import CardReader from './CardReader.svelte';
	import HandActions from './HandActions.svelte';
	import HostCards from './HostCards.svelte';
	import OpeningTable from './OpeningTable.svelte';
	import { setTableRoom } from './piece-look.ts';
	import ScriptSwitch from './ScriptSwitch.svelte';
	import ScriptWriting from './ScriptWriting.svelte';
	import { tableScripts } from './table-scripts.svelte.ts';
	import type { ScriptSource } from '#lib/core/tabletop-simulator/scripts/source.ts';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import PiecePanel from './PiecePanel.svelte';
	import { pieceName, pileName } from './piece-words.ts';
	import { SurfaceView } from './surface-view.svelte.ts';
	import { TableLink } from './table-link.svelte.ts';
	import TableHand from './TableHand.svelte';
	import TableLog from './TableLog.svelte';
	import { TableStanding } from './table-standing.ts';
	import TableStrip from './TableStrip.svelte';
	import TableSurface from './TableSurface.svelte';

	/**
	 * The open table (plan M204; Trevor, 2026-12-26, picked "A Table fills the screen"): cards,
	 * tokens and boards everyone in the room moves by hand, for a game the app doesn't play. It
	 * stands in the Room, on the device that runs it at `/open-table`; everyone else comes with the
	 * room's code in the hash, and goes back to the Room when it is put away.
	 */
	const joined = $derived(normaliseRoomCode(page.url.hash.slice(1)) ?? undefined);
	const room = roomBefore(() => joined);
	const view = new SurfaceView();
	setTableRoom(() => room.code);

	let naming = $state(false);
	let adding = $state(false);
	let puttingAway = $state(false);
	let chosen = $state<string>();
	let sheet = $state(false);
	let coming = $state.raw<{ x: number; y: number; shape: PieceShape }>();
	let overHand = $state(false);

	const player = $derived(room.player);
	const online = $derived(player?.status === 'open');
	const tableId = $derived(player?.view?.lobby?.open ? player.view.lobby.table : undefined);

	let table = $state.raw<TableLink>();
	$effect(() => {
		if (!player) return;
		const link = new TableLink(player);
		link.onSaid = (words) => toast(words);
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
	const standing = new TableStanding();
	const lobby = $derived(room.host.lobby);
	$effect(() => {
		if (joined && !room.hosting) return;
		if (room.host.status !== 'open') return standing.away();
		if (room.playing) return void goto(resolve('/room'), { replaceState: true });
		if (!lobby?.open) return;
		const next = standing.next(lobby.table);
		if (next === 'leave') void goto(resolve('/room'), { replaceState: true });
		else if (next === 'ask') room.host.send({ type: 'lobby-table', table: crypto.randomUUID() });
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

	// The scripts of an imported table run here, on the device that runs the room.
	let asking = $state(false);
	const outHere = $derived(
		room.hosting && room.host.status === 'open' && lobby?.open ? { table: lobby.table } : undefined
	);
	$effect(() => {
		if (outHere) void tableScripts.at(room.host, outHere.table);
	});
	$effect(() => {
		if (!room.hosting) return;
		const own = player?.view?.me.memberId;
		tableScripts.seat(room.people.map(({ id, name }) => ({ member: id, name, host: id === own })));
	});
	async function opened(source: ScriptSource | undefined) {
		if (!lobby?.table) return;
		await tableScripts.opened(room.host, lobby.table, source);
		asking = !!source;
	}
	let writing = $state<string>();
	function press(id: string) {
		if (table?.buttons.find((button) => button.id === id)?.kind === 'input') writing = id;
		else table?.press(id);
	}

	$effect.pre(() => {
		view.table = table?.size ?? TABLE_SIZE;
	});

	const piece = $derived(chosen === undefined ? undefined : table?.pieces?.get(chosen));
	const held = $derived(table?.hand.find(({ id }) => id === chosen));
	const me = $derived(player?.view?.me.memberId);
	/** The chosen pile's settings are open. */
	let settings = $state(false);
	const looking = $derived(!!piece && table?.looking?.id === piece.id);
	/** What they see on looking through it. */
	const inside = $derived(looking ? table?.looking?.seen?.pieces : undefined);
	/** One hand card can go back in a draw pile. */
	const canDraw = $derived(
		!!held && !!deckFor({ shape: held.shape, member: me }, [...(table?.pieces?.values() ?? [])])
	);
	const title = $derived(piece ? (pileName(piece) ?? pieceName(piece)) : '');
	const named = $derived(!!player?.view?.me.name);
	const disabled = $derived(!online || !table?.pieces || !named);

	/** Beside a wide table the pane shows the piece; on a phone a sheet does. */
	function choose(id: string | undefined, beside: boolean) {
		const next = id === undefined ? undefined : table?.pieces?.get(id);
		// Looking through one pile beside the table, pressing another looks through that.
		if (beside && looking && next && next.id !== chosen && canLook(next)) table?.look(next.id);
		else if (id !== chosen || !beside) table?.stopLooking();
		if (id !== chosen || !beside) settings = false;
		chosen = id;
		sheet = id !== undefined && !beside;
	}
	const canLook = ({ shape, use, count }: ShownPiece) =>
		(!!use || shape === 'bag' || count > 1) && mayLook(use, me);
	/** Another of a phone's piles, in the sheet that is open. */
	function turnTo(id: string) {
		const next = table?.pieces?.get(id);
		if (!next) return;
		chosen = id;
		if (canLook(next)) table?.look(id);
		else table?.stopLooking();
	}
	function back() {
		settings = false;
		table?.stopLooking();
	}
	function closeSheet(open: boolean) {
		if (sheet && !open) back();
		sheet = open;
	}
	function act(what: TableAct) {
		table?.act(what);
		// A roll is seen on the table.
		if (what.do === 'roll' || what.do === 'roll-all') sheet = false;
	}
	/** New pieces go in the middle of what this person is looking at. */
	const middle = (down = 1 / 2) => {
		const { x, y } = view.at(view.width / 2, view.height * down);
		return onTable(x, y, view.table);
	};
	function add(what: Omit<Extract<TableAct, { do: 'add' }>, 'do' | 'x' | 'y'> | 'deck') {
		if (what === 'deck') table?.act({ do: 'add-deck', ...middle() });
		else table?.act({ do: 'add', ...what, ...middle() });
	}
	function play({ id, shape }: OwnPiece, at: { x: number; y: number }, down = false) {
		const place = onTable(at.x, at.y, view.table);
		const onto = pileUnder({ id: '', shape, count: 1 }, place, table?.pieces?.values() ?? [])?.id;
		const face = down ? { down: true as const } : {};
		table?.act({ do: 'play', id, ...place, ...face, ...(onto ? { onto } : {}) });
	}
	/** From its buttons it lies alone, near the hand, on no pile that happens to be there. */
	function playOut(id: string, down: boolean) {
		table?.act({ do: 'play', id, ...middle(4 / 5), ...(down ? { down: true } : {}) });
	}
	/** The card read up close, and where it was pressed, which the cards beside it come from. */
	let reading = $state<string>();
	let among = $state.raw<'table' | 'inside' | ReadGroup[]>('table');
	function read(id: string, from: typeof among = 'table') {
		reading = id;
		among = from;
	}
	const readable = $derived.by((): readonly ReadGroup[] => {
		// The list may have been closed since.
		if (typeof among === 'object') return table?.cards ? among : [];
		if (among === 'inside') return [{ name: title, cards: (inside ?? []).filter(canRead) }];
		return [
			{ name: t('open-table.hand'), cards: (table?.hand ?? []).filter(canRead) },
			{ name: t('open-table.onTable'), cards: readableOn(table?.pieces?.values() ?? []) }
		];
	});
	const status = $derived.by(() => {
		if (room.host.problem && !room.code) return t('room.openFailed');
		if (!online) return t('room.connecting');
		// Stays for as long as they run, for whoever comes later too.
		if (table?.scripts) return t('open-table.scripts.status');
		return t('open-table.status', { count: room.people.length });
	});
</script>

{#snippet board(beside: boolean)}
	<TableStrip
		people={room.people}
		code={room.code}
		hands={table?.hands ?? {}}
		acting={table?.acting}
	/>
	{#if table}<TableSurface
			{table}
			{view}
			{chosen}
			onchoose={(id) => choose(id, beside)}
			onbutton={press}
			offline={disabled}
			{coming}
			bind:overHand
		/>
		<TableHand
			hand={table.hand}
			{view}
			{chosen}
			onchoose={(id) => choose(id, beside)}
			onplay={play}
			bind:coming
			over={overHand}
			offline={disabled}
		/>{/if}
{/snippet}
{#snippet tools()}
	<IconButton
		icon="undo"
		label={t('open-table.undo')}
		disabled={disabled || !table?.log.some(canUndo)}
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
	{#if piece && table}<PiecePanel
			{piece}
			{table}
			{me}
			people={room.people}
			bind:settings
			{disabled}
			onact={act}
			onread={read}
			onturn={turnTo}
		/>
	{:else if held}{@render hand(held, false)}{:else}<NoneState
			icon="deal"
			text={t('open-table.choose')}
			fill
		/>{/if}
{/snippet}
{#snippet hand(card: OwnPiece, titled: boolean)}
	<HandActions
		piece={card}
		{titled}
		{disabled}
		{canDraw}
		onread={() => read(card.id)}
		onplay={(down) => playOut(card.id, down)}
		onsend={(to) => table?.act({ do: 'send', id: card.id, to })}
	/>
{/snippet}
{#snippet goBack()}<BackButton label={t('common.back')} hideLabel onclick={back} />{/snippet}
{#snippet cards()}{#if table}<CardList {table} onread={read} />{/if}{/snippet}
{#snippet log()}<TableLog log={table?.log ?? []} said={table?.said ?? []} />{/snippet}
{#snippet people()}<RoomPeople {room} onRename={() => (naming = true)} />{/snippet}
{#snippet session()}
	<RoomSession {room} away>
		<ActionList title={t('room.pane.table')}>
			<ActionRow
				icon="takeInHand"
				label={t('open-table.collect')}
				disabled={disabled || !Object.keys(table?.hands ?? {}).length}
				onclick={() => table?.act({ do: 'collect', ...middle() })}
			/>
			{#if room.hosting && table}<HostCards
					cards={table.cardsState}
					disabled={!online}
					onchange={(on) => room.host.send({ type: 'table-cards-show', on })}
				/>{/if}
			<ScriptSwitch disabled={!online} />
			<ActionRow
				icon="remove"
				label={t('open-table.putAway')}
				disabled={!online}
				onclick={() => (puttingAway = true)}
			/>
		</ActionList>
	</RoomSession>
{/snippet}

<GameCallSound />
{#if room.code && player?.waiting}
	<GuestWaitingRoom code={room.code} waiting={player.waiting} onRename={() => (naming = true)} />
{:else}
	<TableGameScreen
		name={table?.name || t('open-table.title')}
		{status}
		phase="table"
		seats={[]}
		{board}
		{tools}
		{turn}
		turnView={{ label: t('open-table.piece'), icon: 'deal' }}
		views={[
			{ value: 'cards', label: t('open-table.cards'), icon: 'deck', content: cards },
			{ value: 'log', label: t('open-table.log'), icon: 'history', content: log }
		]}
		{people}
		{session}
		testid="open-table"
	/>
{/if}

<OpeningTable
	code={room.hosting && table?.pieces ? room.code : undefined}
	taken={!!table?.pieces?.size}
	onopened={(source) => void opened(source)}
/>
<ConfirmDialog
	bind:open={asking}
	title={t('open-table.scripts.ask')}
	description={t('open-table.scripts.askLine')}
	onConfirm={() => void tableScripts.start()}
/>
<ScriptWriting
	box={table?.buttons.find((button) => button.id === writing)}
	onwrite={(text) => writing !== undefined && table?.press(writing, text)}
	onclose={() => (writing = undefined)}
/>
<CardReader groups={readable} bind:reading />
<CardPeek find={(id) => table?.pieces?.get(id) ?? table?.hand.find((held) => held.id === id)} />
<AddPieceSheet bind:open={adding} onadd={add} />
{#if piece && table}<BottomSheet
		bind:open={() => sheet, closeSheet}
		{title}
		lead={looking || settings ? goBack : undefined}
		><PiecePanel
			{piece}
			{table}
			{me}
			people={room.people}
			sheet
			bind:settings
			{disabled}
			onact={act}
			onread={read}
			onturn={turnTo}
		/></BottomSheet
	>{:else if held}<BottomSheet bind:open={sheet} title={pieceName(held)}
		>{@render hand(held, true)}</BottomSheet
	>{/if}
<RoomNaming {room} bind:open={naming} />
<ConfirmDialog
	bind:open={puttingAway}
	title={t('open-table.putAwayTitle')}
	description={t('open-table.putAwayText')}
	danger
	onConfirm={() => room.host.send({ type: 'lobby-table', table: null })}
/>
