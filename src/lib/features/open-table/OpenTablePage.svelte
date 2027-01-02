<script lang="ts">
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { canUndo, type TableAct } from '#lib/core/open-table/acts.ts';
	import {
		onTable,
		pieceUnder,
		pileUnder,
		TABLE_SIZE,
		type OwnPiece,
		type ShownPiece,
		type PieceShape
	} from '#lib/core/open-table/pieces.ts';
	import { roomTablePicturePath } from '#lib/core/sync/room-table.ts';
	import { placeOf } from '#lib/core/open-table/places.ts';
	import { canRead, readableOn, type ReadGroup } from '#lib/core/open-table/readable.ts';
	import { blockNamed, blocksOf, type ShownScreen } from '#lib/core/open-table/screen-blocks.ts';
	import {
		controlsOf,
		MAX_SCREEN_WORDS,
		pressedPart,
		screenTitle,
		valueOfPress
	} from '#lib/core/open-table/screens.ts';
	import { sortedDice } from '#lib/core/open-table/sort-dice.ts';
	import { normaliseRoomCode } from '#lib/core/sync/room-code.ts';
	import { roomBefore } from '#lib/features/lobby/room-before.svelte.ts';
	import RoomNaming from '#lib/features/lobby/RoomNaming.svelte';
	import RoomPeople from '#lib/features/lobby/RoomPeople.svelte';
	import RoomSession from '#lib/features/lobby/RoomSession.svelte';
	import { roomPlace } from '#lib/features/room/party-route.ts';
	import RulebooksSheet from '#lib/features/rulebooks/RulebooksSheet.svelte';
	import RulesView from '#lib/features/rulebooks/RulesView.svelte';
	import { RuleShelf } from '#lib/features/rulebooks/rule-shelf.svelte.ts';
	import TableGameScreen from '#lib/features/table-game/TableGameScreen.svelte';
	import GameCallSound from '#lib/features/voice/GameCallSound.svelte';
	import GuestWaitingRoom from '#lib/features/waiting-room/GuestWaitingRoom.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ActionList from '#lib/ui/primitives/ActionList.svelte';
	import ActionRow from '#lib/ui/primitives/ActionRow.svelte';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import DiceBar from './DiceBar.svelte';
	import AddPieceSheet from './AddPieceSheet.svelte';
	import CardList from './CardList.svelte';
	import CardPeek from './CardPeek.svelte';
	import CardReader from './CardReader.svelte';
	import GiveHand from './GiveHand.svelte';
	import HandActions from './HandActions.svelte';
	import type { FileScripts } from './kept-scripts.ts';
	import HostCards from './HostCards.svelte';
	import LookSheet from './LookSheet.svelte';
	import { missingHolders } from './missing-hands.ts';
	import OpeningTable from './OpeningTable.svelte';
	import { setTablePictures, setTableRoom } from './piece-look.ts';
	import SaveTable from './SaveTable.svelte';
	import LargeScreens from './screens/LargeScreens.svelte';
	import ScriptSwitch from './ScriptSwitch.svelte';
	import ScriptWriting from './ScriptWriting.svelte';
	import { tableScripts } from './table-scripts.svelte.ts';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import PieceActions from './PieceActions.svelte';
	import { pieceName } from './piece-words.ts';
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
	const room = roomBefore(() => joined, { kind: 'table' });
	const view = new SurfaceView();
	setTableRoom(() => room.code);
	setTablePictures((file) => roomTablePicturePath(room.code ?? '', file));

	let naming = $state(false);
	let adding = $state(false);
	let puttingAway = $state(false);
	let chosen = $state<string>();
	let sheet = $state(false);
	/** The dice that are rolled or sorted next; none for all of them. */
	let picked = $state.raw<ReadonlySet<string>>(new Set());
	/** The dice this person has up close for a Big roll, in order. */
	let big = $state.raw<readonly string[]>([]);
	/** Whether the dice are drawn as solids, which a Big roll needs. */
	let solid = $state(false);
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
		link.onFull = () => toast(t('open-table.full'), t('open-table.fullLine'));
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
		const seating = table?.seating;
		const people = room.people.flatMap(({ id, name }) => {
			const person = { member: id, name, host: id === own };
			if (!seating) return [person];
			// Whoever came when every place was taken only watches.
			const place = placeOf(seating, id);
			return place < 0 ? [] : [{ ...person, place }];
		});
		tableScripts.seat(people);
	});
	function putAway() {
		if (lobby?.table) tableScripts.putAway(lobby.table);
		room.host.send({ type: 'lobby-table', table: null });
	}
	async function opened(scripts: FileScripts | undefined) {
		if (!lobby?.table) return;
		await tableScripts.opened(room.host, lobby.table, scripts);
		asking = !!scripts;
	}
	/** The box that is written in, one of a script's buttons or on a game's own screen. */
	let writing = $state<string>();
	const box = $derived.by(() => {
		if (writing === undefined) return undefined;
		const part = pressedPart(table?.screens ?? [], writing);
		if (part) {
			const { words: value, longest = MAX_SCREEN_WORDS, lines } = part;
			return { label: part.tip ?? part.hint, value, longest, lines };
		}
		const button = table?.buttons.find(({ id }) => id === writing);
		return button && { label: button.label || button.tip, value: button.value };
	});
	function pressScreen(id: string, value: string | undefined) {
		if (value === undefined) writing = id;
		else table?.press(id, value);
	}
	function press(id: string, beside: boolean) {
		const part = pressedPart(table?.screens ?? [], id);
		if (part) pressScreen(id, valueOfPress(part));
		else if (blockNamed(table?.screens ?? [], id)) openScreen(id, beside);
		else if (table?.buttons.find((button) => button.id === id)?.kind === 'input') writing = id;
		else table?.press(id);
	}

	$effect.pre(() => {
		view.show(table?.size ?? TABLE_SIZE, table?.opens);
	});

	const piece = $derived(chosen === undefined ? undefined : table?.pieces?.get(chosen));
	const tableDice = $derived([...(table?.pieces?.values() ?? [])].filter(({ die }) => die));
	const pickedDice = $derived(tableDice.filter(({ id }) => picked.has(id)));
	const looseDice = $derived(tableDice.filter(({ locked }) => !locked));
	const lined = $derived(big.filter((id) => looseDice.some((die) => die.id === id)));
	const held = $derived(table?.hand.find(({ id }) => id === chosen));
	const inside = $derived(table?.inside);
	const looked = $derived(inside && table?.pieces?.get(inside.id));
	// The game's own screens: what is over the whole view has a place in the panel, and what lies
	// on the table opens beside it, or in a sheet on a phone.
	const blocks = $derived(
		(table?.screens ?? [])
			.filter(({ at }) => !at)
			.flatMap((screen) => blocksOf(screen).map((block) => ({ screen, block })))
	);
	let seen = $state.raw<readonly number[]>([]);
	const unseen = $derived(blocks.filter(({ block }) => !seen.includes(block.id)).length);
	let shownScreen = $state<string>();
	/** How many were opened, each of which turns the pane to it. */
	let opens = $state(0);
	const loose = $derived(blockNamed(table?.screens ?? [], shownScreen));
	/** What it lies on, such as a board its maker put there for it. */
	const underLoose = $derived(
		loose?.screen.at &&
			pieceUnder(
				loose.screen.at,
				(loose.screen.width * loose.screen.at.unit) / 2,
				table?.pieces?.values() ?? []
			)
	);
	const onPiece = $derived(
		piece
			? table!.screens
					.filter(({ at, parts }) => at?.on === piece.id && controlsOf(parts).length)
					.map((screen) => ({ screen }))
			: []
	);
	const insideTitle = $derived(looked ? pieceName(looked) : t('open-table.look'));
	const named = $derived(!!player?.view?.me.name);
	const disabled = $derived(!online || !table?.pieces || !named);

	/** The host's device alone is told who is here, and gives a missing person's hand away. */
	const missing = $derived(
		room.hosting && !room.sample
			? missingHolders(
					table?.hands ?? {},
					room.host.members,
					room.host.present,
					t('open-table.whoLeft')
				)
			: []
	);
	let giving = $state<GiveHand>();
	function giveHand(from: string, to: string | undefined) {
		const where = to === undefined ? middle() : { to };
		room.host.send({ type: 'table-give-hand', from, ...where });
	}

	/**
	 * Beside a wide table the pane shows the piece; on a phone a sheet does. A die is picked with
	 * the ones picked before it, or put back, and the sheet waits until it is asked for.
	 */
	function choose(id: string | undefined, beside: boolean) {
		shownScreen = undefined;
		if (id !== undefined && table?.pieces?.get(id)?.die) {
			const next = pickedDice.map((die) => die.id).filter((other) => other !== id);
			if (!picked.has(id)) next.push(id);
			picked = new Set(next);
			chosen = next.at(-1);
			sheet = false;
			return;
		}
		picked = new Set();
		chosen = id;
		sheet = id !== undefined && !beside;
	}
	function openScreen(id: string, beside: boolean) {
		chosen = undefined;
		picked = new Set();
		shownScreen = id;
		opens++;
		sheet = !beside;
	}
	function act(what: TableAct) {
		// Up close only their order changes there, not where they lie.
		if (what.do === 'sort' && lined.length) {
			big = sortedDice(looseDice.filter(({ id }) => lined.includes(id))).map(({ id }) => id);
			return;
		}
		table?.act(what);
		// What is inside opens in a sheet of its own, and a roll is seen on the table.
		if (what.do === 'look' || what.do === 'roll') sheet = false;
		if (what.do === 'roll' || what.do === 'sort') {
			picked = new Set();
			if (piece?.die) chosen = undefined;
		}
	}
	/** Brings the picked dice up close, or all of them, and puts them back. */
	function closeUp() {
		const these = pickedDice.some(({ locked }) => !locked) ? pickedDice : looseDice;
		big = lined.length ? [] : these.map(({ id }) => id);
		picked = new Set();
		if (piece?.die) chosen = undefined;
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
		if (among === 'inside')
			return [{ name: insideTitle, cards: (inside?.pieces ?? []).filter(canRead) }];
		return [
			{ name: t('open-table.hand'), cards: (table?.hand ?? []).filter(canRead) },
			{ name: t('open-table.onTable'), cards: readableOn(table?.pieces?.values() ?? []) }
		];
	});
	const shelf = new RuleShelf();
	$effect(() => () => shelf.read(undefined));
	/** Where the host adds the game's rulebooks. */
	let shelving = $state(false);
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
		{missing}
		code={room.code}
		hands={table?.hands ?? {}}
		acting={table?.acting}
	/>
	{#if table}<TableSurface
			{table}
			{view}
			{chosen}
			{picked}
			{lined}
			onclose={closeUp}
			bind:solid
			onchoose={(id) => choose(id, beside)}
			onbutton={(id) => press(id, beside)}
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
		>
			{#snippet dice()}<DiceBar
					dice={lined.length ? looseDice.filter(({ id }) => lined.includes(id)) : tableDice}
					big={lined.length > 0}
					onbig={solid ? closeUp : undefined}
					picked={pickedDice}
					onmore={beside ? undefined : () => (sheet = true)}
					{disabled}
					onact={act}
				/>{/snippet}
		</TableHand>{/if}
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
{#snippet large(blocks: readonly ShownScreen[], on?: ShownPiece)}<LargeScreens
		{blocks}
		piece={on}
		offline={disabled}
		onpress={pressScreen}
	/>{/snippet}
{#snippet pieceScreens()}{@render large(onPiece, piece)}{/snippet}
{#snippet screens()}<LargeScreens
		{blocks}
		offline={disabled}
		onseen={() => (seen = blocks.map(({ block }) => block.id))}
		onpress={pressScreen}
	/>{/snippet}
{#snippet turn()}
	{#if loose}{@render large([loose], underLoose)}
	{:else if piece}{@render pieceScreens()}<PieceActions
			{piece}
			{disabled}
			onact={act}
			onread={() => read(piece.id)}
		/>
	{:else if held}<HandActions
			piece={held}
			onread={() => read(held.id)}
			{disabled}
			onplay={(down) => playOut(held.id, down)}
		/>{:else}<NoneState icon="deal" text={t('open-table.choose')} fill />{/if}
{/snippet}
{#snippet cards()}{#if table}<CardList {table} onread={read} />{/if}{/snippet}
{#snippet rules(beside: boolean)}<RulesView
		{shelf}
		books={table?.books ?? []}
		{beside}
		onadd={room.hosting && online ? () => (shelving = true) : undefined}
	/>{/snippet}
{#snippet log()}<TableLog log={table?.log ?? []} said={table?.said ?? []} />{/snippet}
{#snippet people()}<RoomPeople
		{room}
		onRename={() => (naming = true)}
		{missing}
		onGive={(holder) => giving?.ask(holder)}
	/>{/snippet}
{#snippet session()}
	<RoomSession {room} away>
		<ActionList title={t('room.pane.table')}>
			<ActionRow
				icon="takeInHand"
				label={t('open-table.collect')}
				disabled={disabled || !Object.keys(table?.hands ?? {}).length}
				onclick={() => table?.act({ do: 'collect', ...middle() })}
			/>
			{#if room.hosting && room.code && lobby?.table}
				<SaveTable
					code={room.code}
					place={lobby.table}
					name={table?.name}
					disabled={disabled || !table?.pieces?.size}
				/>
			{/if}
			{#if room.hosting && table}<HostCards
					cards={table.cardsState}
					disabled={!online}
					onchange={(on) => room.host.send({ type: 'table-cards-show', on })}
				/>{/if}
			{#if room.hosting}<ActionRow
					icon="glossary"
					label={t('rulebooks.list')}
					disabled={!online}
					onclick={() => (shelving = true)}
					data-testid="open-table-rulebooks"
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
		phase="table-{opens}"
		themeBands={['text', 'book', 'dice', 'icons', 'colours']}
		seats={[]}
		{board}
		{tools}
		{turn}
		turnView={{ label: t('open-table.piece'), icon: 'deal' }}
		views={[
			{ value: 'cards', label: t('open-table.cards'), icon: 'deck', content: cards },
			{
				value: 'rules',
				label: t('rulebooks.title'),
				icon: 'glossary',
				content: rules,
				page: shelf.wide && table?.books.length ? 'wide' : 'usual'
			},
			{ value: 'log', label: t('open-table.log'), icon: 'history', content: log },
			{
				value: 'screens',
				label: t('open-table.screens'),
				icon: 'gameScreens',
				content: screens,
				away: !blocks.length,
				count: unseen
			}
		]}
		{people}
		{session}
		testid="open-table"
	/>
{/if}

<OpeningTable
	code={room.hosting && table?.pieces ? room.code : undefined}
	place={lobby?.table ?? undefined}
	taken={!!table?.pieces?.size}
	onopened={(scripts) => void opened(scripts)}
/>
<ConfirmDialog
	bind:open={asking}
	title={t('open-table.scripts.ask')}
	description={t('open-table.scripts.askLine')}
	onConfirm={() => void tableScripts.start()}
/>
<ScriptWriting
	{box}
	onwrite={(text) => writing !== undefined && table?.press(writing, text)}
	onclose={() => (writing = undefined)}
/>
<CardReader groups={readable} bind:reading />
<CardPeek find={(id) => table?.pieces?.get(id) ?? table?.hand.find((held) => held.id === id)} />
<AddPieceSheet bind:open={adding} onadd={add} />
{#if loose}<BottomSheet
		bind:open={sheet}
		title={screenTitle(loose.block ?? loose.screen) ?? t('open-table.screen')}
		>{@render large([loose], underLoose)}</BottomSheet
	>{:else if piece}<BottomSheet bind:open={sheet} title={pieceName(piece)}
		>{@render pieceScreens()}<PieceActions
			onread={() => read(piece.id)}
			{piece}
			titled
			{disabled}
			onact={act}
		/></BottomSheet
	>{:else if held}<BottomSheet bind:open={sheet} title={pieceName(held)}
		><HandActions
			piece={held}
			onread={() => read(held.id)}
			titled
			{disabled}
			onplay={(down) => playOut(held.id, down)}
		/></BottomSheet
	>{/if}
<LookSheet
	title={insideTitle}
	pieces={inside?.pieces}
	{disabled}
	canPutOut={looked?.shape === 'bag' || (looked?.count ?? 0) > 1}
	onpick={(at, to) => inside && table?.act({ do: 'pick', id: inside.id, at, rev: inside.rev, to })}
	onread={(id) => read(id, 'inside')}
	onclose={() => table && (table.inside = undefined)}
/>
<RulebooksSheet
	bind:open={shelving}
	books={table?.books ?? []}
	disabled={!online}
	onadd={(book) => room.host.send({ type: 'table-book-add', book })}
	onremove={(id) => room.host.send({ type: 'table-book-remove', id })}
/>
<RoomNaming {room} bind:open={naming} />
<GiveHand bind:this={giving} people={room.people} me={room.me} {disabled} ongive={giveHand} />
<ConfirmDialog
	bind:open={puttingAway}
	title={t('open-table.putAwayTitle')}
	description={t('open-table.putAwayText')}
	danger
	onConfirm={putAway}
/>
