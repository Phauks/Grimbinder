<script lang="ts">
	import { typeJoins } from '#lib/core/model/selectors.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { resolve } from '$app/paths';
	import type { Alignment } from '#lib/core/data/index.ts';
	import type { Command } from '#lib/core/engine/index.ts';
	import type { SeatId, TileId } from '#lib/core/model/index.ts';
	import {
		bagSlots,
		dealPairs,
		nextDrawSeat,
		openDrawSeats,
		type BagSlot
	} from '#lib/core/rules/setup/bag-plan.ts';
	import { seatRoles } from '#lib/core/sync/seat-roles.ts';
	import { seatsToName } from '#lib/core/sync/room-seating.ts';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import { preferences } from '#lib/ui/preferences.svelte.ts';
	import { gameSettings } from '#lib/features/game-settings/game-settings.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import type { SetupGamePort } from './game-port.ts';
	import RevealDialog from './RevealDialog.svelte';
	import { seatLabel } from './seat-label.ts';
	import { tileMarks, type TileMark } from './tile-face.ts';
	import { seatName } from '#lib/features/game/seat-label.ts';
	import { showCharacters } from '#lib/features/room/show-characters.ts';
	import { noPhoneDraw } from '#lib/features/room/no-phone-draw.svelte.ts';
	import Sentence from '#lib/features/characters/Sentence.svelte';
	import { slot as fillSlot } from '#lib/features/characters/slots.ts';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import BagTiles from './BagTiles.svelte';
	import SetupNav from './SetupNav.svelte';
	import LeaveGuard from './LeaveGuard.svelte';
	import BagSettings from './BagSettings.svelte';
	import JoinButton from './JoinButton.svelte';
	import { arrangeSeats } from './arrange-seats.ts';
	import { openingSeating } from '#lib/features/grimoire/seats/seating-mode.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import { dealCheck } from './deal-check.svelte.ts';
	import { remindersHref } from './setup-steps.ts';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import { setLeaveGuard } from '#lib/features/shell/shell.ts';
	import { drawLock, keepScreenOn } from './draw-lock.svelte.ts';
	import PinDialog from './PinDialog.svelte';
	import ScriptName from '#lib/features/scripts/ScriptName.svelte';
	import { scriptLogo } from '#lib/core/data/index.ts';
	import { shownGameScript } from '#lib/features/scripts/shown-script.ts';
	import { loadOfficialData, officialData } from '#lib/features/characters/game-data.svelte.ts';
	import { onMount, untrack } from 'svelte';
	import { goto, pushState } from '$app/navigation';
	import { page } from '$app/state';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import { roomHost } from '#lib/features/room/host.svelte.ts';
	import LatePlayerFlow from '#lib/features/late-player/LatePlayerFlow.svelte';

	interface Props {
		port: SetupGamePort;
	}

	let { port }: Props = $props();

	const game = $derived(port.game);
	const lookup = $derived(port.lookup);
	const bag = $derived(game?.bag);
	const drawSlots = $derived(bag ? bagSlots(bag) : []);
	// Players with no phone, after Show characters (Trevor, 2026-11-01): each one's dealt tile
	// is held again, with their name on it, for the usual reveal and Confirm on this device.
	const noPhone = $derived(new Set(noPhoneDraw.waiting(game?.gameId)));
	// A character set on the board, with no tile (the Gardener, or tokens handed out on the
	// board): a tile of its own after the bag's, held, with the player's name on it.
	const roles = $derived(game && lookup ? seatRoles(game, lookup) : {});
	const seatTiles = $derived.by(() => {
		const tiled = new Set(drawSlots.map((s) => s.seatId));
		const seats = (game?.seating ?? []).filter(
			(id) => noPhone.has(id) && !tiled.has(id) && roles[id]?.characterId
		);
		return new Map(seats.map((seatId) => [`seat:${seatId}` as TileId, seatId]));
	});
	const slots = $derived<BagSlot[]>([
		...drawSlots.map((s) =>
			s.state === 'drawn' && s.seatId && noPhone.has(s.seatId)
				? { ...s, state: 'held' as const }
				: s
		),
		...[...seatTiles].map(([tileId, seatId], i) => ({
			tileId,
			number: drawSlots.length + i + 1,
			state: 'held' as const,
			seatId
		}))
	]);
	// While players with no phone see theirs, their tiles come first, in name order (Trevor,
	// 2026-11-06: "it should sort names alphabetically, not random"); a seen one stays put.
	const shownOrder = $derived(noPhoneDraw.order(game?.gameId));
	const shownSlots = $derived.by(() => {
		if (!shownOrder.length) return slots;
		const at = (s: BagSlot) => (s.seatId ? shownOrder.indexOf(s.seatId) : -1);
		const named = slots.filter((s) => at(s) >= 0).sort((a, b) => at(a) - at(b));
		return [...named, ...slots.filter((s) => at(s) < 0)];
	});
	const next = $derived(game ? nextDrawSeat(game) : undefined);
	// A stray tap mid-draw must not leave the draw (Trevor, 2026-10-16).
	const inBag = $derived(drawSlots.filter((s) => s.state !== 'drawn').length);
	// Numbers, letters, symbols, colours or Random on the face-down tiles (Storyteller
	// settings). Random is seeded by the game and bag, so it stays put across reloads.
	const face = $derived(preferences.current.tileFace);
	const faces = $derived(
		tileMarks(
			slots.length,
			face,
			`${game?.gameId ?? ''}:${slots[0]?.tileId ?? ''}`,
			gameSettings.current.tileOrderRandom
		)
	);
	const marks = $derived<TileMark[]>(
		faces.map((mark, i) => {
			const seatId = slots.find((s) => s.number === i + 1)?.seatId;
			return game && seatId && noPhone.has(seatId)
				? { kind: 'player', name: seatName(game, seatId) }
				: mark;
		})
	);
	const markName = (number: number) => marks[number - 1]?.name ?? String(number);
	let revealing = $state<TileId | undefined>(undefined);
	let revealOpen = $state(false);
	/** What the tile being revealed shows, whether from the bag or set on the board. */
	const tile = $derived.by(() => {
		if (!revealing) return undefined;
		const seatId = seatTiles.get(revealing);
		const shows = seatId && roles[seatId]?.characterId;
		if (seatId && shows) return { tileId: revealing, shows, drawnBySeat: seatId, confirmed: true };
		const bagTile = bag?.tiles[revealing];
		return (
			bagTile && {
				...bagTile,
				traveller: !!game && typeJoins(game, lookup?.get(bagTile.grimoire)?.type)
			}
		);
	});
	const slot = $derived(slots.find((s) => s.tileId === revealing));

	// ── The locked pass-the-phone draw (Trevor, 2026-10-19) ──
	// While locked, leaving the draw asks for the Storyteller's PIN and the screen stays on.
	// Hold to see character is its own Bag draw setting (Trevor, 2026-10-20).
	const locked = $derived(game ? drawLock.isLocked(game.gameId) : false);
	// Locked, the title is the script, logo and name, in place of "Draw" (Trevor, 2026-10-19).
	onMount(() => void loadOfficialData());
	const script = $derived(
		game && officialData.current ? shownGameScript(game.script, officialData.current) : undefined
	);
	const logo = $derived(script && scriptLogo(script));
	/**
	 * The slot machine reveal's reel: every character a player can be dealt on the script,
	 * taken ones too, so it gives nothing away (Trevor, 2026-10-22).
	 */
	const reel = $derived(
		(script?.characters ?? []).filter((c) =>
			(['townsfolk', 'outsider', 'minion', 'demon'] as const).some((type) => type === c.type)
		)
	);
	// After Show characters it says who it is for (Trevor, 2026-12-23: "it goes back to the draw
	// screen. Not sure why").
	const title = $derived(
		(locked && script?.meta.name) ||
			t(noPhone.size ? 'room.roles.noPhone' : inBag > 0 ? 'setup.draw.pick' : 'setup.draw')
	);
	let pinOpen = $state(false);
	let pinMode = $state<'set' | 'unlock'>('set');
	/** The way out the PIN was asked for, taken once it's right. */
	let pending: (() => void) | undefined;
	async function askPin(mode: 'set' | 'unlock', leave?: () => void) {
		if (mode === 'set' && game && drawLock.hasPin(game.gameId)) {
			// The game's PIN is set already: locking again is one tap (Trevor, 2026-10-26).
			if (!page.state.drawLocked) await pushState('', { drawLocked: true });
			await drawLock.lock(game.gameId);
			return;
		}
		if (mode === 'set' && !page.state.drawLocked) {
			lockAsked = true;
			// Before the sheet opens (see Back while locked, below).
			await pushState('', { drawLocked: true });
		}
		pending = leave;
		pinMode = mode;
		pinOpen = true;
	}
	function pinDone() {
		const leave = pending;
		pending = undefined;
		leave?.();
	}
	$effect(() => {
		if (!locked) return;
		const release = keepScreenOn();
		const unguard = setLeaveGuard((leave) => void askPin('unlock', leave));
		return () => {
			unguard();
			release();
		};
	});
	// ── Back while locked (Trevor, 2026-10-25): Android's back swipe previews the screen under
	// this one before the app can say no, and Characters would show who is in the bag. So the
	// locked draw puts an entry of its own on top: the swipe previews the locked draw itself.
	// Landing back on the entry under it puts the entry back and asks for the PIN.
	// The swipe shows the screen as it was when the entry went on, so it goes on as Lock is
	// tapped, before the sheet opens: the snapshot is the draw, never the PIN being typed.
	$effect(() => {
		if (!locked) return;
		untrack(() => {
			if (!page.state.drawLocked) pushState('', { drawLocked: true });
		});
	});
	// Closing Lock the draw without locking takes the entry off again.
	let lockAsked = false;
	$effect(() => {
		const open = pinOpen;
		untrack(() => {
			if (open) return;
			const asked = lockAsked;
			lockAsked = false;
			if (asked && !locked && page.state.drawLocked) history.back();
		});
	});
	/** The draw's entry was on top, so its going means Back (not a reload, which drops it). */
	let wasOnTop = false;
	$effect(() => {
		const onTop = page.state.drawLocked;
		untrack(() => {
			const back = wasOnTop && !onTop;
			wasOnTop = !!onTop;
			if (!back || !locked) return;
			// The right PIN unlocks and stays here; Back then leaves as on an unlocked draw.
			void pushState('', { drawLocked: true }).then(() => askPin('unlock'));
		});
	});

	function send(command: Command): boolean {
		const result = port.dispatch(command);
		if (!result.ok) toast(t('setup.couldNot'), result.error.message);
		return result.ok;
	}

	/**
	 * Open seats with a player's name: whoever draws may be any of them, so the reveal offers
	 * their names and the draw moves to the seat whose name is picked (Trevor, 2026-11-16: the
	 * draw named the first player, when the name should start blank and the list show).
	 */
	function openNames(seatId: SeatId | undefined): { seatId: SeatId; name: string }[] {
		if (!game) return [];
		const seats = game.seats;
		const open = [...(seatId ? [seatId] : []), ...openDrawSeats(game)];
		return game.seating.flatMap((id) => {
			const name = seats[id].playerName;
			return open.includes(id) && name ? [{ seatId: id, name }] : [];
		});
	}

	/** Names on seats that have a character or hold a tile, so the reveal doesn't offer them. */
	function takenNames(seatId: SeatId | undefined): string[] {
		if (!game) return [];
		const seats = game.seats;
		const offered = new Set(openNames(seatId).map((o) => o.seatId));
		return game.seating.flatMap((id) => {
			const name = !offered.has(id) ? seats[id].playerName : undefined;
			return name ? [name] : [];
		});
	}

	function label(seatId: SeatId | undefined): string {
		return game && seatId ? seatLabel(game, seatId) : t('common.none');
	}

	// A player with no phone says they are who the tile names before it opens, so no one looks
	// at another's character by mistake (Trevor, 2026-11-06: "we should have some confirmation
	// that they are that player").
	let whoTile = $state<TileId>();
	let whoOpen = $state(false);
	const whoSeat = $derived(slots.find((s) => s.tileId === whoTile)?.seatId);
	const whoTitle = $derived(
		// eslint-disable-next-line grim/names-as-badges -- the dialog's plain-text name; shown as a badge (heading)
		game && whoSeat ? t('setup.draw.areYou', { name: seatName(game, whoSeat) }) : ''
	);
	function draw(tileId: TileId, state: string) {
		const holder = slots.find((s) => s.tileId === tileId)?.seatId;
		if (state === 'held' && holder && noPhone.has(holder)) {
			whoTile = tileId;
			whoOpen = true;
			return;
		}
		if (state === 'held') {
			revealing = tileId;
			revealOpen = true;
			return;
		}
		// More tiles than seats (a bag built off-count and confirmed): the tile gets a new
		// seat rather than being stranded in the bag (Trevor, 2026-10-18: warn, never lock).
		let seatId = next;
		if (!seatId && send({ type: 'AddSeat' }) && port.game) seatId = nextDrawSeat(port.game);
		if (!seatId) {
			toast(t('setup.draw.everySeat'), t('setup.draw.everySeatHint'));
			return;
		}
		if (send({ type: 'DrawTile', seatId, tileId })) {
			revealing = tileId;
			revealOpen = true;
		}
	}

	// On a computer, Enter draws: the held tile again if there is one, else a tile at random.
	function onWindowKey(event: KeyboardEvent) {
		if (revealOpen || event.key !== 'Enter' || event.repeat || event.defaultPrevented) return;
		const target = event.target as HTMLElement | null;
		if (target?.closest('input, textarea, select, button, a, [role="dialog"]')) return;
		if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
		const held = slots.find((s) => s.state === 'held');
		const inBag = slots.filter((s) => s.state === 'in-bag');
		const pick = held ?? inBag[Math.floor(Math.random() * inBag.length)];
		if (!pick) return;
		event.preventDefault();
		draw(pick.tileId, pick.state);
	}

	/*
	 * Deal to everyone (Trevor, 2026-10-26: "auto select characters and send to players"): every
	 * tile left goes to an empty seat at random, phone or not (some players use a physical
	 * token). Nobody sees theirs yet: the board opens with the deal to check, and Show
	 * characters there shows them (Trevor, 2026-12-22). It asks first only when players have
	 * already drawn, so a stray tap can't end a draw that is under way.
	 */
	let dealOpen = $state(false);
	const started = $derived(drawSlots.some((s) => s.state !== 'in-bag'));
	let bagOpen = $state(false);
	let late = $state<LatePlayerFlow>();
	// Past three icons, the rest go in ⋯ (Trevor, 2026-12-18); locked, there is no ⋯.
	const more = $derived(
		locked || !game
			? []
			: [
					{
						value: 'seating',
						label: t('room.seating.title'),
						icon: 'arrange' as const,
						onSelect: (): void => void arrangeSeats(port, 'draw')
					},
					{
						// Add late player (Trevor, 2026-10-30), its own feature.
						value: 'late-player',
						label: t('late-player.button'),
						icon: 'latePlayer' as const,
						disabled: !late?.usable(),
						onSelect: (): void => late?.start()
					},
					{
						value: 'bag-draw',
						label: t('settings.groupSetup'),
						icon: 'bag' as const,
						onSelect: (): void => {
							bagOpen = true;
						}
					}
				]
	);
	async function deal() {
		if (!game) return;
		// Seats choosing a Traveller on their phones take no tile (Trevor, 2026-10-31).
		const choosing = new Set(roomHost().travellerPick?.seats.map((s) => s.seatId));
		for (let i = 0; i < dealPairs(game, Math.random, choosing).seatsShort; i++)
			send({ type: 'AddSeat' });
		// Phones in the room that sit nowhere yet take the unnamed seats, so each gets its own.
		const named = port.game;
		if (!named) return;
		const namedSeats = named.seating.map((id) => named.seats[id]);
		const phones: SeatId[] = [];
		for (const { seatId, playerName } of seatsToName(roomHost().unseatedInGame, namedSeats)) {
			send({ type: 'RenameSeat', seatId, playerName });
			phones.push(seatId);
		}
		const current = port.game;
		if (!current) return;
		const { pairs } = dealPairs(current, Math.random, choosing);
		for (const { seatId, tileId } of pairs) {
			if (!send({ type: 'DrawTile', seatId, tileId })) return;
			if (!send({ type: 'ConfirmDraw', tileId })) return;
		}
		// The app runs this game, so there is no Storyteller to check it: each player sees theirs.
		if (gameSettings.of(current.gameId).narrated) {
			if (port.game && lookup) showCharacters(port.game, lookup, { phones });
			fetchVoice();
			return;
		}
		dealCheck.start(
			current.gameId,
			pairs.map((p) => p.seatId)
		);
		await port.flush();
		await goto(remindersHref(current.gameId));
	}

	/** The narrator's lines for the characters just dealt, while the players look at theirs. */
	function fetchVoice() {
		const { game, lookup } = port;
		const data = officialData.current;
		if (!game || !lookup || !data) return;
		void import('#lib/features/narrator/fetch-game-lines.ts').then(({ fetchGameLines }) =>
			fetchGameLines(game, lookup, data)
		);
	}

	function confirm(details: { playerName: string; alignment?: Alignment }) {
		if (!tile?.drawnBySeat) return;
		let seatId = tile.drawnBySeat;
		const { tileId } = tile;
		const name = details.playerName.trim();
		// A player with no phone seeing a tile dealt to them: already theirs in the grimoire.
		if (tile.confirmed) noPhoneDraw.done(seatId);
		else {
			// The name of another open seat: the draw is that player's, so it moves to their seat.
			const key = name.toLocaleLowerCase();
			const theirs = openNames(seatId).find(
				(o) => o.seatId !== seatId && o.name.toLocaleLowerCase() === key
			);
			if (theirs) {
				if (!send({ type: 'CancelDraw', tileId })) return;
				if (!send({ type: 'DrawTile', seatId: theirs.seatId, tileId })) return;
				seatId = theirs.seatId;
			}
			if (!send({ type: 'ConfirmDraw', tileId, alignment: details.alignment })) return;
		}
		// No name given keeps the seat's own: the draw never wipes a player's name.
		if (name && name !== (game?.seats[seatId]?.playerName ?? '')) {
			send({ type: 'RenameSeat', seatId, playerName: name });
		}
		revealOpen = false;
	}
</script>

<svelte:window onkeydown={onWindowKey} />

<Page {title} {more} {locked} fill>
	{#snippet lead()}
		{#if locked}<ScriptName name={script?.name} {logo} size="lead" />{/if}
	{/snippet}
	{#snippet actions()}
		<!-- Locked: only the lock itself; nothing else can be used (Trevor, 2026-10-19). -->
		{#if !locked && port.openGame}<JoinButton game={port.openGame} />{/if}
		{#if game}
			<IconButton
				icon="lock"
				label={locked ? t('setup.lock.unlock') : t('setup.lock.lock')}
				aria-pressed={locked}
				data-testid="draw-lock"
				onclick={() => void askPin(locked ? 'unlock' : 'set')}
			/>
		{/if}
	{/snippet}

	<ErrorBoundary area="setup">
		{#if !game || (!bag && !slots.length)}
			<p class="empty" data-testid="no-bag">{t('setup.draw.noBag')}</p>
		{:else}
			<!-- The draw is done: back to the Storyteller. -->
			{#snippet handBack()}
				{#if inBag === 0}<p class="hand-back" data-testid="hand-back">
						{t('setup.lock.handBack')}
					</p>{/if}
			{/snippet}
			<!--
				No "Next: Seat 5" (Trevor, 2026-10-19): the real draw order is never known, and the
				Storyteller may want to hide it.
			-->
			<BagTiles
				slots={shownSlots}
				{marks}
				seatLabel={label}
				onpick={(s) => draw(s.tileId, s.state)}
				below={locked ? handBack : undefined}
			/>
		{/if}
	</ErrorBoundary>

	{#if game}
		<LeaveGuard
			when={inBag > 0 && !locked}
			within={(url) => openingSeating(game.gameId, url)}
			title={t('setup.leave.title')}
			body={t('setup.leave.body', { count: inBag, total: slots.length })}
		/>
		<!-- Locked: no way back to the characters or on to the board (Trevor, 2026-10-19). -->
		{#if !locked}<SetupNav
				backHref={resolve('/game/[gameId]/setup', { gameId: game.gameId })}
				backLabel={t('setup.step.characters')}
			>
				{#snippet next()}
					<!-- Deal to everyone while tiles are left, the board beside it; then the board,
					     with its setup reminders tray open. -->
					{#if inBag > 0}
						<span class="deal">
							<IconButton
								icon="grimoire"
								label={t('setup.grimoire')}
								href={remindersHref(game.gameId)}
							/>
							<Button
								variant="accent"
								icon="deal"
								disabled={bag?.order.length === 0}
								onclick={() => (started ? (dealOpen = true) : void deal())}
								>{t('setup.deal')}</Button
							>
						</span>
					{:else}
						<Button variant="accent" icon="forward" href={remindersHref(game.gameId)}
							>{t('setup.grimoire')}</Button
						>
					{/if}
				{/snippet}
			</SetupNav>{/if}
	{/if}
</Page>

{#if game}<LatePlayerFlow bind:this={late} {game} {lookup} {send} />{/if}
<BagSettings {port} face="none" bind:open={bagOpen} />

{#if tile && slot && lookup}
	{@const shows = lookup.get(tile.shows)}
	{#if shows}
		<RevealDialog
			bind:open={revealOpen}
			number={markName(slot.number)}
			{shows}
			needsAlignment={!tile.confirmed && 'traveller' in tile && tile.traveller}
			seatLabel={label(tile.drawnBySeat)}
			playerName={(tile.confirmed &&
				tile.drawnBySeat &&
				game?.seats[tile.drawnBySeat]?.playerName) ||
				''}
			seatNames={openNames(tile.drawnBySeat).map((o) => o.name)}
			taken={takenNames(tile.drawnBySeat)}
			holdToReveal={gameSettings.current.holdToReveal}
			reel={gameSettings.current.slotMachine ? reel : []}
			confirmOnClose
			onConfirm={confirm}
		/>
	{/if}
{/if}

<ConfirmDialog bind:open={dealOpen} title={t('setup.deal.title')} onConfirm={() => void deal()}>
	<p class="deal-text">{t('setup.deal.body', { count: inBag })}</p>
</ConfirmDialog>

{#if game && whoSeat}
	<ConfirmDialog
		bind:open={whoOpen}
		title={whoTitle}
		onConfirm={() => {
			revealing = whoTile;
			revealOpen = true;
		}}
	>
		{#snippet heading()}<Sentence text={t('setup.draw.areYou', { name: fillSlot('name') })}
				>{#snippet fill()}<PlayerBadge name={seatName(game, whoSeat)} />{/snippet}</Sentence
			>{/snippet}
	</ConfirmDialog>
{/if}

{#if game}
	<PinDialog bind:open={pinOpen} gameId={game.gameId} mode={pinMode} onDone={pinDone} />
{/if}

<style>
	/* On a phone its words take two lines, in the bar's own height, so nothing is cut off. */
	.deal {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-width: 0;
		line-height: 1.15;
	}
	.deal :global(.button) {
		min-width: 0;
		line-height: inherit;
		text-align: start;
	}
	.deal-text {
		margin: 0;
	}
	.hand-back {
		margin: var(--space-2) 0;
	}
	.empty {
		margin: var(--space-4) 0;
	}
</style>
