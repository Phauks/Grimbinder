<script lang="ts">
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import type { Snippet } from 'svelte';
	import SeatNoteMark from '#lib/ui/seating/SeatNoteMark.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { CharacterId, LoadedScript } from '#lib/core/data/index.ts';
	import { parsePublicLook, type PublicSeat } from '#lib/core/sync/public-projection.ts';
	import { parsePlayersPhase } from '#lib/core/rules/game-phase.ts';
	import { finalGrimoireOf, type PlayerGrimTown } from './player-grim-town.ts';
	import CharacterPicker from '#lib/features/characters/CharacterPicker.svelte';
	import CharacterToken from '#lib/features/characters/CharacterToken.svelte';
	import { officialData } from '#lib/features/characters/game-data.svelte.ts';
	import { roomHost } from '#lib/features/room/host.svelte.ts';
	import { gameKey, lastRoom } from '#lib/features/room/player.svelte.ts';
	import { releaseRoom, useRoom } from '#lib/features/room/room-connection.ts';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import type { EndedGame } from '#lib/features/board/device-notes.ts';
	import SeatDisc from '#lib/ui/seating/SeatDisc.svelte';
	import BoardCentreCall from '#lib/features/voice/BoardCentreCall.svelte';
	import { gameCallOf } from '#lib/features/voice/game-call.svelte.ts';
	import SeatCamera from '#lib/features/voice/SeatCamera.svelte';
	import { seatFrame } from '#lib/core/frames/index.ts';
	import { boardLooks } from '#lib/features/board/board-looks.svelte.ts';
	import BoardBackdrop from '#lib/features/board/BoardBackdrop.svelte';
	import BoardCorner from '#lib/features/grimoire/BoardCorner.svelte';
	import { drawnLook } from '#lib/features/board/shared-look.ts';
	import { roomImagePath } from '#lib/core/sync/room-images.ts';
	import { screenTheme, themeColours } from '#lib/ui/themes/screen-theme.svelte.ts';
	import {
		cornerFit,
		cornerObstacles,
		keepClear,
		nameBoxes
	} from '#lib/features/board/board-geometry.ts';
	import { watchRootFont } from '#lib/ui/root-font.svelte.ts';
	import PlayerSeatReminders from './PlayerSeatReminders.svelte';
	import PlayerSeating from './PlayerSeating.svelte';
	import BoardReminder from '#lib/features/board/BoardReminder.svelte';
	import ReminderTokenRow from '#lib/features/board/ReminderTokenRow.svelte';
	import { playerLook, reminderWords, remindersOn } from './player-reminders.ts';
	import { PlayerReminderState } from './player-reminders.svelte.ts';
	import PlayerReminderBin from './PlayerReminderBin.svelte';
	import { TrayGestures } from '#lib/features/board/tray-gestures.svelte.ts';
	import { playerTrayPlaces } from './player-tray-places.ts';
	import BoardLogo from '#lib/features/scripts/BoardLogo.svelte';
	import { scriptLogo } from '#lib/core/data/script-logo.ts';
	import { preferences } from '#lib/ui/preferences.svelte.ts';
	import { markBoardShown } from '#lib/ui/board-cover.ts';
	import { playerSettings } from './player-settings.svelte.ts';
	import {
		DEFAULT_SEAT_LAYOUT,
		parseAspect,
		parseSeatLayout
	} from '#lib/ui/seating/seat-layout.ts';
	import { ringAboveTray } from './tray-ring.ts';
	import {
		GENERIC_GUESSES,
		genericGuess,
		guessesOf,
		readGuesses,
		toggleGuess,
		travellerGuess,
		travellerTeam,
		writeGuesses,
		type GenericGuess,
		type Guesses,
		type SeatGuess
	} from './grim-guesses.ts';
	import GenericGuessToken from './GenericGuessToken.svelte';
	import SplitGuessFace from './SplitGuessFace.svelte';
	import SeatGuessChips from './SeatGuessChips.svelte';
	import SeatNotesDialog from '#lib/ui/notes/SeatNotesDialog.svelte';
	import { deleteSeatNote, saveSeatNote, seatNotes } from './seat-notes.svelte.ts';
	import SeatNotesRow from './SeatNotesRow.svelte';
	import { TYPE_LABELS } from '#lib/features/reference/labels.ts';
	import { matchesShape } from './MatchShapeButton.svelte';
	import PlayerGrimTools from './PlayerGrimTools.svelte';
	import GenericGuessGrid from './GenericGuessGrid.svelte';
	import SeatPictureMenu from './SeatPictureMenu.svelte';
	import SeatAvatarButton from './SeatAvatarButton.svelte';
	import type { ProfileWords } from '#lib/core/profile/index.ts';
	import { wordsOf } from '#lib/core/sync/room-look.ts';
	import FullScreenStage from '#lib/ui/layout/FullScreenStage.svelte';
	import { fitAboveBar } from '#lib/ui/fit-above-bar.ts';
	import { localGuessKey, localPickable, localSeats, localTown } from './local-town.svelte.ts';
	import { saveLocalTown, toggleGhostVote as toggleVote } from './local-town.svelte.ts';
	import { setOffScript, setTraveller } from '#lib/core/town/local-town.ts';
	import LocalSeatCount from './LocalSeatCount.svelte';
	import LocalSeatRows from './LocalSeatRows.svelte';
	import { seatLabel } from './seat-label.ts';
	import { playerHandMarks, seatMarks } from './hand-seat-marks.ts';
	import { localArranging, localLayout } from './local-arranging.ts';

	/**
	 * /play's Grim tab (Trevor, 2026-10-19): the town as everyone at the table knows it, from
	 * the live room this phone joined. Who is alive or dead, who has spent their ghost vote,
	 * and the Travellers the town was told about; nothing else, so it never says more than the
	 * table does. A tap puts the player's own guess of a seat's character on it, kept on this
	 * phone only. Drawn as the Storyteller's board is (plan J13): its background and vignette,
	 * the seats where the board has them, the script's logo and the corner's lines.
	 */
	interface Props {
		script: LoadedScript;
		/** The town from the Storyteller's board or Public Town; a phone reads its room. */
		town?: PlayerGrimTown;
		/** A Public Town display (Trevor, 2026-10-26): nothing to tap, nothing of this device's. */
		display?: boolean;
		/** Full screen in the town's top right corner: the player screen's Grim (PlayerScreen) and Public Town. */
		fullScreen?: boolean;
		/** More of that corner, before Full screen; told whether the town fills the screen. */
		corner?: Snippet<[boolean]>;
		/**
		 * The player screen's notebook key: with no room and no Storyteller's town, the player
		 * keeps their own town under it (plan M55, a players-only game).
		 */
		localKey?: string;
	}

	let { script, town, display = false, fullScreen = false, corner, localKey }: Props = $props();
	/** This phone's call (online play): faces on the seats and in the middle of the town. */
	const gameCall = gameCallOf();

	// svelte-ignore state_referenced_locally
	const code = town ? (town.roomCode ?? town.guessKey) : lastRoom();
	// svelte-ignore state_referenced_locally
	const player = !town && code ? useRoom(code) : undefined;
	$effect(() => () => {
		if (player) releaseRoom(player);
	});

	/**
	 * A players-only game (plan M55, Trevor 2026-11-05): no room and no Storyteller, so this
	 * phone keeps its own seats, names, deaths and ghost votes, and the player marks them.
	 */
	const local = $derived(!town && !code && !display ? localKey : undefined);
	const localTable = $derived<PlayerGrimTown | undefined>(
		local ? { seats: localSeats(local) } : undefined
	);
	const table = $derived(town ?? player?.view?.public ?? localTable);
	const seats = $derived(table?.seats ?? []);
	/** Where this game's guesses and seat notes are kept: per game (`gameKey`). */
	const kept = $derived(
		display
			? undefined
			: town
				? town.guessKey
				: code
					? gameKey(code)
					: local
						? localGuessKey(local)
						: undefined
	);
	let guesses = $state<Guesses>({});
	/** The reminder tokens this player put on seats (Trevor, 2026-10-26), kept as guesses are. */
	const reminders = new PlayerReminderState();
	let bin = $state<ReturnType<typeof PlayerReminderBin>>();
	let seating = $state<ReturnType<typeof PlayerSeating>>(); // Seating on the grim (plan J38).
	let townEl = $state<HTMLElement>();
	/**
	 * What a finger does with the tray and the tokens on seats: the Storyteller bank's own
	 * gestures (Trevor, 2026-11-10: "I just want them to be the same"), with this phone's tokens.
	 */
	const gestures = new TrayGestures(() =>
		playerTrayPlaces(() => ({ reminders, town: townEl, seats, points, size }))
	);
	let held = $state<string>(); // The seat a finger is on, its reminder lines under "While held".
	/** The seat the room gave this phone; it has a ring on the grim. */
	const mine = $derived(player?.view?.me.seatId);
	/** The player's own notes on each seat (Trevor, 2026-10-24), shared with the Notes tab. */
	// Set in an effect, not a derived, so the derived below follows the notes it reads.
	let book = $state<ReturnType<typeof seatNotes>>();
	$effect.pre(() => {
		guesses = kept ? readGuesses(kept) : {};
		reminders.load(kept);
		book = kept ? seatNotes(kept) : undefined;
	});
	/**
	 * The eye (Trevor, 2026-10-26: "Hide grim guesses, eyeball feature like we use in notes"):
	 * on, the town shows only what the table knows, with none of this player's guesses or notes.
	 */
	const hiding = $derived(playerSettings.current.hideGuesses);
	const notes = $derived(hiding ? {} : (book?.notes ?? {}));
	/** The player's own reminders, hidden by the eye with their guesses. */
	const visible = $derived(hiding ? {} : reminders.current);
	// Share, the QR code and every sheet blur the Grim behind them, as over the board
	// (Trevor, 2026-10-26: players at the table could read guesses behind Share).
	$effect(() => markBoardShown());
	let noteOpen = $state(false);

	/**
	 * The finished grimoire the Storyteller shared at game end (Share grim, R5), over the town
	 * until closed (Trevor, 2026-11-15: full screen, the player's guesses kept under it); its
	 * History steps through on this phone only. Or Grim view's, live (2026-11-16).
	 */
	const final = $derived(finalGrimoireOf(town, player, code));
	let showFinal = $state(true);
	let arrivedAt = $state(0);
	$effect(() => {
		if (final) arrivedAt = Date.now();
	});
	const over = $derived<EndedGame | undefined>(
		final && !final.live ? ({ endedAt: arrivedAt, ...final.ended } as EndedGame) : undefined
	);

	const nameOf = (seat: PublicSeat) =>
		seat.playerName ?? t('common.seat', { number: seat.seatNumber });
	function pictureOf(seat: PublicSeat): string | undefined {
		const hash = (town ? town.pictures : player?.view?.pictures)?.[seat.seatId];
		const room = town ? town.roomCode : code;
		if (hash && room) return roomImagePath(room, hash);
		return town && !town.roomCode && !display ? roomHost().pictureOf(seat.seatId) : undefined;
	}

	/** A seat's player's tag-line and details, from wherever its picture comes (2026-11-01). */
	function wordsOfSeat(seat: PublicSeat): ProfileWords | undefined {
		const words = (town ? town.profiles : player?.view?.profiles)?.[seat.seatId];
		if (words) return words;
		if (!town || town.roomCode || display) return undefined;
		const member = roomHost().members.find((m) => m.seatId === seat.seatId);
		return member ? wordsOf(member) : undefined;
	}

	// The board's own layout, read like a saved one, so a bad one never stops the drawing; a
	// players-only town's is the player's own.
	const layout = $derived(
		local ? localLayout(local) : table?.layout ? parseSeatLayout(table.layout) : DEFAULT_SEAT_LAYOUT
	);
	let width = $state(0);
	let height = $state(0);
	const board = $derived({ width, height });
	// The Storyteller's places round the ring, in the board's shape if switched on (2026-10-27).
	const aspect = $derived(parseAspect(table?.layout?.aspect));
	const unit = 16;
	// The ring keeps clear of the top right's controls, as the board's of its timer row.
	let toolsW = $state(0);
	let toolsH = $state(0);
	const tools = $derived(display ? undefined : { w: toolsW + 12, h: toolsH + 12 });
	// The player's reminders keep clear of them too (Trevor, 2026-11-10), as on the board.
	const toolsClear = $derived(
		tools && toolsW > 0 ? [{ x: width - tools.w / 2, y: tools.h / 2, w: tools.w, h: tools.h }] : []
	);
	const fit = $derived(matchesShape(display));
	const placement = $derived(
		ringAboveTray({ seats, layout, board, aspect, fit, tools, tray: !display }, preferences.current)
	);
	const { chip, foot, ring, ringPoints, size, points } = $derived(placement);
	const arrange = localArranging(() => ({
		local,
		seats,
		layout,
		points,
		size,
		board,
		townEl,
		ring
	}));

	// The corner's script name keeps clear of every seat and name, as on the board.
	const root = watchRootFont();
	const rootFont = $derived(root.current);
	const names = $derived(
		nameBoxes({ names: seats.map(nameOf), seats: ringPoints, size, unit, rootFont, board: ring })
	);
	const cornerBoxes = $derived(
		cornerObstacles(ringPoints, names, size, boardLooks.current.nameOffset, ring)
	);
	const fitCorner = $derived(cornerFit(cornerBoxes, ring));
	// The player's reminders keep off the controls and the corner's script name, as on the
	// board (Trevor, 2026-12-03: tokens were under the tray and the name).
	let titleW = $state(0);
	let titleH = $state(0);
	const title = $derived({ w: titleW, h: titleH });
	let middle = $state<{ w: number; h: number }>(); // The seating ask in the town's middle.
	const reminderClear = $derived([
		...toolsClear,
		...(middle?.w ? [{ x: width / 2, y: height / 2, w: middle.w + 12, h: middle.h + 12 }] : []),
		...keepClear({ edge: { w: 0, h: 0 }, timer: undefined, title, board: ring })
	]);

	/** The characters this player guessed on any seat, and the Travellers the town knows. */
	const firstReminders = $derived([
		...new Set([
			...Object.values(guesses)
				.flat()
				.filter((id) => !genericGuess(id)),
			...seats.flatMap((seat) => seat.traveller ?? [])
		])
	]);

	// The Storyteller's background, vignette and logo, the same on every device whatever its own
	// settings or theme (Trevor, 2026-10-26); the script's own image only as a web link.
	/** The live room a seat's profile can add friends from (plan F2). */
	const friendRoom = $derived(display ? undefined : town ? town.roomCode : code);
	const look = $derived(drawnLook(parsePublicLook(table?.look)));
	// The room's picture (Trevor, 2026-10-26), or the board's own on the Storyteller's device.
	const pictureRoom = $derived(town ? (town.pictureRoom ?? town.roomCode) : code);
	let pictureUrl = $state<string>();
	$effect(() => {
		const picture = town?.picture;
		pictureUrl = picture && URL.createObjectURL(picture);
		return () => {
			if (picture) URL.revokeObjectURL(pictureUrl!);
		};
	});
	const scriptImage = $derived(
		/^https:\/\//.test(script.meta?.background ?? '') ? script.meta?.background : undefined
	);
	// The board's own colours in the town, not the player's sheet background.
	const boardColours = $derived(screenTheme.current ? themeColours(preferences.theme) : undefined);
	const logo = $derived(scriptLogo(script));
	let logoFailed = $state(false);

	const characterOf = (id: CharacterId | undefined) =>
		id === undefined
			? undefined
			: (script.characters.find((c) => c.id === id) ??
				officialData.current?.characters.find((c) => c.id === id));

	let open = $state(false);
	let chosen = $state<PublicSeat>();
	/** The seat in the sheet as it is now, after the player renamed or marked it. */
	const current = $derived(chosen && (seats.find((s) => s.seatId === chosen?.seatId) ?? chosen));
	function choose(seat: PublicSeat, event?: MouseEvent) {
		const target = event?.target instanceof Element ? event.target : null;
		// The dead badge is the ghost vote's own switch, as on the board (SeatToken).
		if (local && seat.dead && target?.closest('[data-testid="dead-mark"]'))
			return toggleVote(local, seat.seatId);
		// A token tapped in the bin goes on the seat tapped next.
		if (gestures.dropOnSeat(seat.seatId) || seating?.claim(seat)) return;
		// Hidden guesses never open in a sheet either.
		if (hiding) return;
		chosen = seat;
		// The note mark opens the note (Trevor, 2026-10-25); anywhere else, the seat's sheet.
		if (target?.closest('.mark.note')) noteOpen = true;
		else open = true;
	}
	/** A generic guess's word: its character type, or Good or Evil. */
	const genericLabel = (g: GenericGuess) =>
		g.type ? TYPE_LABELS[g.type] : g.team === 'good' ? 'Good' : 'Evil';
	const guessName = (value: string | undefined) => {
		const generic = genericGuess(value);
		return generic ? genericLabel(generic) : characterOf(value)?.name;
	};

	function save(next: Guesses) {
		if (!kept) return;
		guesses = next;
		writeGuesses(kept, guesses);
	}
	/**
	 * A tap in the sheet adds a guess first, or takes it off (up to three a seat,
	 * Trevor 2026-10-25); the sheet stays open so the next can be added.
	 */
	function guess(characterId: CharacterId) {
		if (!chosen) return;
		save(
			current?.traveller
				? travellerGuess(guesses, chosen.seatId, characterId)
				: toggleGuess(guesses, chosen.seatId, characterId)
		);
	}
	// A players-only game's picker adds other Travellers, and with Off script any character.
	const offScript = $derived(!!local && !!localTown(local).offScript);
	const pickable = $derived(
		local
			? localPickable(script.characters, officialData.current?.characters ?? [], offScript)
			: script.characters
	);
	/** What the seat picker shows as chosen: a Traveller's seat its Traveller, else the guesses. */
	const picked = $derived(
		!chosen
			? []
			: local && current?.traveller
				? [current.traveller]
				: guessesOf(guesses, chosen.seatId)
	);
	/**
	 * A tap in a players-only game's picker: a Traveller is what the town was told, so it marks
	 * the seat as that Traveller, and a second tap takes it off again; any other character takes
	 * the Traveller off and is a guess.
	 */
	function pick(characterId: CharacterId) {
		if (!chosen) return;
		if (!local) return guess(characterId);
		const seatId = chosen.seatId;
		const traveller = pickable.find((c) => c.id === characterId)?.type === 'traveller';
		const next = traveller && current?.traveller !== characterId ? characterId : undefined;
		if (traveller || current?.traveller)
			saveLocalTown(local, setTraveller(localTown(local), seatId, next));
		if (!traveller) save(toggleGuess(guesses, seatId, characterId));
	}
	/** A players-only seat's marked Traveller leads its guesses (Trevor, 2026-11-16). */
	const markedTraveller = (seat: PublicSeat | undefined): SeatGuess[] => {
		const known = local ? characterOf(seat?.traveller) : undefined;
		return known ? [{ id: known.id, character: known }] : [];
	};
	/** Only Good or Evil for a Traveller's seat, whose character the town knows (Trevor, 2026-10-26). */
	const guessChoices = $derived(
		current?.traveller ? GENERIC_GUESSES.filter((g) => !g.type) : GENERIC_GUESSES
	);
	/**
	 * The seat's guesses, newest first, as its token and its sheet show them: on a Traveller's
	 * seat only Good or Evil, and none this script can't name.
	 */
	const listed = (seatId: string) => {
		const seat = seats.find((s) => s.seatId === seatId);
		return guessesOf(guesses, seatId).flatMap((id): SeatGuess[] => {
			const generic = genericGuess(id);
			if (generic)
				return seat?.traveller && generic.type
					? []
					: [{ id, generic, label: genericLabel(generic) }];
			const character = seat?.traveller ? undefined : characterOf(id);
			return character ? [{ id, character }] : [];
		});
	};

	/** The seats marked for the token in hand, as on the board, by the characters they show. */
	const inHandMarks = $derived(
		playerHandMarks(script, officialData.current, gestures.inHand, seats, (s) =>
			hiding ? s.traveller : (s.traveller ?? characterOf(listed(s.seatId)[0]?.id)?.id)
		)
	);
	const label = (seat: PublicSeat) =>
		seatLabel(seat, {
			name: nameOf(seat),
			mine: seat.seatId === mine,
			traveller: characterOf(seat.traveller)?.name,
			guesses: hiding ? [] : listed(seat.seatId).flatMap((g) => guessName(g.id) ?? []),
			reminders: remindersOn(visible, seat.seatId).map(reminderWords),
			note: !!notes[seat.seatId]
		});
</script>

<!-- Loaded only once a final grimoire arrives: it brings the Storyteller's whole board, which
     every joining phone would otherwise download before Join game shows. -->
{#if final}{#await import('./FinalGrimoireDialog.svelte') then { default: FinalGrimoireDialog }}<FinalGrimoireDialog
			bind:open={showFinal}
			grimoire={final.grimoire}
			live={final.live}
			{over}
			room={final.room}
		/>{/await}{/if}
{#if seats.length === 0 || (!code && !local)}
	<NoneState testid="grim-none" />
{:else}
	{#snippet townBoard()}
		<div
			class="town"
			class:display
			bind:clientWidth={width}
			bind:clientHeight={height}
			class:holding={!!arrange.drag}
			style:--name-scale={boardLooks.current.nameSize}
			style:--name-offset={boardLooks.current.nameOffset}
			style:--foot-room={display ? undefined : `${foot}px`}
			style={boardColours}
			data-board-colours={boardColours ? '' : undefined}
			data-testid="player-grim"
			bind:this={townEl}
			{@attach fitAboveBar}
		>
			<BoardBackdrop
				contained
				url={pictureUrl ??
					(look.image && pictureRoom
						? roomImagePath(pictureRoom, look.image)
						: look.script
							? scriptImage
							: undefined)}
				preset={look.preset}
				moving={look.moving}
				vignette={look.vignette}
			/>
			{#if look.logo !== undefined}
				<BoardLogo
					src={logo}
					name={script.meta?.hideTitle ? undefined : script.meta?.name}
					opacity={look.logo}
					onfail={() => (logoFailed = true)}
				/>
			{/if}
			<!-- The call's middle, over the logo (online play, On the seats): the Storyteller's
			     face and your own, with your microphone and camera. -->
			{#if gameCall?.call && !display}<BoardCentreCall call={gameCall.call} />{/if}
			{#each seats as seat, i (seat.seatId)}
				{@const point = arrange.shown[i]}
				{@const hand = seatMarks(inHandMarks, gestures, seat.seatId)}
				{@const known = characterOf(seat.traveller)}
				<!-- A Traveller's seat takes only an alignment, shown in its icon's colour. -->
				{@const team = known && !hiding ? travellerTeam(guesses, seat.seatId)?.team : undefined}
				<!-- Every guess on the token at once, split when there are two or three (Trevor,
				     2026-11-13); with none, the player's avatar (plan R6) or the seat number. -->
				{@const all = known || hiding ? [] : listed(seat.seatId)}
				{@const guessed = all[0]?.generic ?? all[0]?.character}
				{@const shown = known ?? guessed}
				<!-- A display's seats are only drawn: nothing on the table's tablet can be tapped. -->
				<svelte:element
					this={display ? 'div' : 'button'}
					type={display ? undefined : 'button'}
					role={display ? 'img' : undefined}
					class="seat"
					class:dragging={arrange.drag?.seatId === seat.seatId}
					class:front={arrange.front === seat.seatId}
					data-hold-moves={local ? '' : undefined}
					data-mine={seat.seatId === mine || undefined}
					data-guess={(!known && !!guessed && shown === guessed) || undefined}
					style:left="{point?.x ?? 50}%"
					style:top="{point?.y ?? 50}%"
					aria-label={label(seat)}
					data-testid="grim-seat"
					onclick={display ? undefined : (event: MouseEvent) => choose(seat, event)}
					onpointerdown={() => (held = seat.seatId)}
					{@attach local && arrange.seat(seat.seatId, () => points[i])}
				>
					<SeatDisc
						{size}
						dead={seat.dead}
						notInPlay={seat.notInPlay ? t('common.notInPlay') : undefined}
						name={nameOf(seat)}
						number={seat.seatNumber}
						{...hand}
						drop={hand.drop || arrange.reorderTarget === seat.seatId}
						face={shown ? face : undefined}
						vote={seat.ghostVote}
						avatar={seat.avatar}
						picture={pictureOf(seat)}
						usedVote={boardLooks.current.usedGhostVote}
						frame={seatFrame(seat.frame)}
						marks={notes[seat.seatId] ? marks : undefined}
						camera={gameCall?.onSeats.has(seat.seatId) ? camera : undefined}
					/>
					{#snippet camera(covers: boolean)}<SeatCamera seatId={seat.seatId} {covers} />{/snippet}
					{#snippet marks()}
						<!-- The board's own mark (SeatNoteMark): tapping it opens the note, as on the board. -->
						<SeatNoteMark />
					{/snippet}
					{#snippet face()}
						{#if !known && all.length > 1}<SplitGuessFace
								entries={all}
								{size}
							/>{:else if shown && 'key' in shown}<GenericGuessToken
								guess={shown}
								label={genericLabel(shown)}
								{size}
							/>{:else if shown}<CharacterToken
								character={shown}
								alignment={shown === known ? team : undefined}
								{size}
							/>{/if}
					{/snippet}
				</svelte:element>
			{/each}
			<!-- The player's own reminders, in front of each seat as on the board; a tap opens the
			     seat's reminders. -->
			<PlayerSeatReminders
				{seats}
				points={arrange.shown}
				{board}
				{size}
				reminders={visible}
				{names}
				{characterOf}
				bind:held
				clear={reminderClear}
				area={ring}
				{gestures}
			/>
			{#if !display}<PlayerReminderBin
					bind:this={bin}
					characters={script.characters}
					guessed={firstReminders}
					{gestures}
					town={townEl}
					{chip}
					{characterOf}
					disabled={hiding}
					{reminders}
					now={parsePlayersPhase(player?.view?.public?.now)}
				/>{/if}
			{#if player}<PlayerSeating
					bind:this={seating}
					bind:middle
					{player}
					ring={{ seats, points, size }}
					{board}
					town={townEl}
					{nameOf}
					shape={{ aspect, fit, area: ring }}
					onTap={(seat) => choose(seat)}
				/>{/if}
			<!-- The Grim tab's controls, top right; with Full screen, in its corner. A Public
			     Town display shows only public things. -->
			{#if !display && !fullScreen}{@render grimTools(true)}{/if}
			<!-- The board's corner, line for line as the Storyteller's board shows it (Trevor,
			     2026-10-24); its name opens Game info (Trevor, 2026-10-30), nothing to share. -->
			<BoardCorner
				meta={script.meta}
				storytellerName={table?.storytellerName}
				corner={table?.corner}
				roomCode={town ? (town.roomCode ?? roomHost().code) : code}
				logo={logo && !logoFailed ? logo : undefined}
				watching
				townInfo={display ? undefined : { roomCode: friendRoom, storyteller: table?.storyteller }}
				fitRoom={fitCorner}
				bind:titleW
				bind:titleH
				{width}
				{rootFont}
			/>
		</div>
	{/snippet}
	<!-- Full screen in the town's top right corner (Trevor, 2026-10-27: players too, "same thing
	     as town square"), the Storyteller's player view too (Trevor, 2026-10-28). -->
	{#if fullScreen}<FullScreenStage
			corner={stageCorner}
			bind:cornerWidth={toolsW}
			bind:cornerHeight={toolsH}>{@render townBoard()}</FullScreenStage
		>{:else}{@render townBoard()}{/if}
{/if}

<!-- On the town, among the round buttons: its name is read out, not shown. -->
{#snippet townSeatCount()}{#if local}<LocalSeatCount
			notesKey={local}
			count={seats.length}
			hideLabel
		/>{/if}{/snippet}
{#snippet grimTools(placed: boolean)}<PlayerGrimTools
		{placed}
		cameraViews={!!gameCall?.call}
		seats={local ? townSeatCount : undefined}
		matchShape={!local}
		bind:width={toolsW}
		bind:height={toolsH}
		shaped={!!aspect}
		final={final && (final.live ? 'live' : 'final')}
		{showFinal}
		onFinal={(on) => (showFinal = on)}
		info={{ meta: script.meta, table, roomCode: friendRoom }}
	/>{/snippet}
<!-- Full screen's corner: this grim's controls, the page's own, then Full screen. -->
{#snippet stageCorner(filled: boolean)}
	{#if !display}{@render grimTools(false)}{/if}
	{@render corner?.(filled)}
{/snippet}

{#snippet pictureMenu()}<SeatPictureMenu room={player!} seat={chosen!} />{/snippet}
<!-- The player's avatar, left of the seat's name and guesses (Trevor, 2026-10-27); a tap
     opens their profile (2026-10-28). -->
{#snippet seatAvatar()}<SeatAvatarButton
		avatar={chosen!.avatar!}
		name={nameOf(chosen!)}
		picture={pictureOf(chosen!)}
		frame={chosen!.frame}
		words={wordsOfSeat(chosen!)}
		friend={friendRoom ? { code: friendRoom, seatId: chosen!.seatId } : undefined}
	/>{/snippet}
<BottomSheet
	bind:open
	title={current ? `${t('common.seat', { number: current.seatNumber })} · ${nameOf(current)}` : ''}
	actions={player && chosen ? pictureMenu : undefined}
	lead={chosen?.avatar ? seatAvatar : undefined}
>
	<!-- This seat's guesses, newest first, at the top (Trevor, 2026-10-25). A tap on one takes
	     it off, the same toggle as the picker below (Trevor, 2026-11-10). Then the note, a row
	     of its own, so the two never read as one. -->
	<!-- A players-only game: what the town knows about this seat, marked by the player (plan M55). -->
	{#if local && current}<LocalSeatRows notesKey={local} seat={current} />{/if}
	<div class="row" data-testid="seat-guesses">
		<span class="row-label">{t('player.grim.guesses')}</span>
		<SeatGuessChips
			entries={chosen ? [...markedTraveller(current), ...listed(chosen.seatId)] : []}
			onPick={(id) => (id === current?.traveller ? pick(id) : guess(id))}
		/>
	</div>
	<!-- The player's tokens on the seat (Trevor, 2026-10-26, as tokens 2026-10-30); a tap on one
	     opens its About, where it comes off, as on the board's sheet (Trevor, 2026-11-01). -->
	<div class="row" data-testid="seat-reminders">
		<span class="row-label">{t('player.grim.reminders')}</span><ReminderTokenRow inline oneLine
			>{#each chosen ? remindersOn(reminders.current, chosen.seatId) : [] as reminder, i (i)}<BoardReminder
					{...playerLook(reminder, characterOf)}
					onTap={() => chosen && bin?.showAbout(chosen.seatId, reminder)}
				/>{:else}<NoneState inline />{/each}</ReminderTokenRow
		>
	</div>
	<!-- The player's own notes on this seat (Trevor, 2026-10-24; several since 2026-10-26), each
	     its own card (2026-10-31). -->
	<SeatNotesRow
		notes={(chosen && notes[chosen.seatId]) || []}
		onSave={(note) => kept && chosen && saveSeatNote(kept, chosen.seatId, note)}
		onDelete={(noteId) => kept && chosen && deleteSeatNote(kept, chosen.seatId, noteId)}
	/>
	<!-- A seat by its type alone, or only good or evil (Trevor, 2026-10-24), above the
	     characters; a Traveller's seat has only Good and Evil, and no characters, except in a
	     players-only game, where the player marks the Traveller there (Trevor, 2026-11-10). -->
	<GenericGuessGrid
		choices={guessChoices}
		label={genericLabel}
		pressed={(key) => !!chosen && guessesOf(guesses, chosen.seatId).includes(key)}
		onGuess={guess}
	/>
	{#if local}<Toggle
			label={t('player.grim.offScript')}
			checked={offScript}
			onChange={(on) => saveLocalTown(local!, setOffScript(localTown(local!), on))}
		/>{/if}
	{#if local || !current?.traveller}<CharacterPicker
			characters={pickable}
			selected={picked}
			onSelect={pick}
		/>{/if}
</BottomSheet>

<SeatNotesDialog
	bind:open={noteOpen}
	title={chosen ? t('player.grim.notesTitle', { name: nameOf(chosen) }) : ''}
	notes={(chosen && notes[chosen.seatId]) || []}
	onSave={(note) => kept && chosen && saveSeatNote(kept, chosen.seatId, note)}
	onDelete={(noteId) => kept && chosen && deleteSeatNote(kept, chosen.seatId, noteId)}
/>

<style>
	/* Guesses and Note: one labelled row each, with a line between them (Trevor: rows with
	   dividers), so a guess never reads as a note. */
	.row {
		display: grid;
		grid-template-columns: calc(6 * var(--u)) 1fr;
		align-items: center;
		gap: var(--space-2);
		width: 100%;
		min-height: var(--tap-target);
		padding: var(--space-1) 0;
		border-bottom: 1px solid var(--border);
	}
	.row-label {
		font-family: var(--font-control);
		font-weight: 600;
	}
	/* The board's shape (plan J13): the screen's width, seats as on the Storyteller's board. */
	.town {
		position: relative;
		isolation: isolate; /* BoardBackdrop's vignette sits under the seats, in the town */
		overflow: hidden;
		border-radius: var(--radius-md);
		width: 100%;
		/* No taller than the room above the tab bar, so ring and tray (--foot-room) show
		   unscrolled (fitAboveBar, Trevor 2026-11-16: B), or with Notes beside, the room above
		   them (--panel-room). An upright screen keeps 60dvh of ring: a short phone scrolls. */
		height: max(var(--floor), min(var(--tall), var(--fit-height, var(--tall))));
		--tall: var(--panel-room, calc(75dvh + var(--foot-room, 0rem)));
		--floor: 40dvh;
	}
	@media (orientation: portrait) {
		.town {
			--floor: calc(60dvh + var(--foot-room, 0rem));
		}
	}
	/* On a themed screen the town keeps the board's own surface, as on the Storyteller's. */
	.town[data-board-colours] {
		background: var(--page-background);
		color: var(--on-surface);
	}
	.display .seat {
		cursor: default;
	}
	/* A players-only town's seat moves under a held finger, so the browser must not pan. */
	.seat[data-hold-moves] {
		touch-action: none;
	}
	/* The seat last touched draws over the others; a held one lifts and the rest darken, as
	   on the board (BoardSeats). */
	.seat.front {
		z-index: var(--z-above);
	}
	.seat.dragging {
		z-index: var(--z-above-2);
		scale: 1.12;
		cursor: grabbing;
	}
	.holding .seat:not(.dragging) {
		opacity: 0.35;
		transition: opacity var(--duration-fast);
	}
	.seat {
		position: absolute;
		display: grid;
		justify-items: center;
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		transform: translate(-50%, -50%);
		cursor: pointer;
	}
	/* Your own seat has a steady ring (Trevor, 2026-10-26/27: "having ring is good enough"), in
	   the text colour: the accent (red in some themes) would read as an alignment. */
	.seat[data-mine] :global(.disc) {
		outline: calc(0.2 * var(--u)) solid var(--on-surface);
		outline-offset: calc(0.2 * var(--u));
		border-radius: 50%;
	}
	/* A guess is the player's own, unlike what the town was told. Only the seat's face: a
	   token's SVG circle is a .face too, and drew dashed square edges (2026-10-28). */
	.seat[data-guess] :global(.disc > .face) {
		opacity: 0.75;
		outline: calc(0.15 * var(--u)) dashed var(--on-surface-muted);
		outline-offset: calc(0.1 * var(--u));
	}
</style>
