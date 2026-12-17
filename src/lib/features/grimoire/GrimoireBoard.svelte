<script lang="ts">
	import { offerScriptToReports } from '#lib/features/reports/report-script.svelte.ts';
	import type { NightStep } from '#lib/core/rules/night/night-order.ts';
	import GuidedStep from '#lib/features/grimoire/night/GuidedStep.svelte';
	import NightStrip from '#lib/features/grimoire/night/NightStrip.svelte';
	import HistoryStrip from './HistoryStrip.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { revivedToday, tonightFromLog } from '#lib/features/grimoire/night/night-steps.ts';
	import { boardNightSteps, stepWakes } from '#lib/core/rules/night/board-steps.ts';
	import { changedCharacters, diedToday, type ShareChoices } from '#lib/core/engine/index.ts';
	import { liveDayTimer, timerFacts } from '#lib/features/day/day-timer.svelte.ts';
	import AlignmentDraw from '#lib/features/grimoire/seats/AlignmentDraw.svelte';
	import { endedGames, type EndedGame } from '#lib/features/board/device-notes.ts';
	import { roomHost } from '#lib/features/room/host.svelte.ts';
	import RoomPanel from '#lib/features/room/RoomPanel.svelte';
	import { preferences } from '#lib/ui/preferences.svelte.ts';
	import { gameSettings } from '#lib/features/game-settings/game-settings.svelte.ts';
	import { watchRootFont } from '#lib/ui/root-font.svelte.ts';
	import GameBackdrop from './GameBackdrop.svelte';
	import { boardLooks } from '#lib/features/board/board-looks.svelte.ts';
	import BoardLogo from '#lib/features/scripts/BoardLogo.svelte';
	import { goto, replaceState } from '$app/navigation';
	import { onMount, untrack } from 'svelte';
	import { REMINDERS_HASH } from '#lib/features/setup/setup-steps.ts';
	import LateSeatOnBoard from '#lib/features/late-player/LateSeatOnBoard.svelte';
	import { resolve } from '$app/paths';
	import type { CharacterId } from '#lib/core/data/index.ts';
	import {
		boardRuleCount,
		charactersInPlay,
		type ReminderId,
		type SeatId
	} from '#lib/core/model/index.ts';
	import InfoTokensSheet from '#lib/features/info-tokens/InfoTokensSheet.svelte';
	import { infoSheetCharacters } from '#lib/features/info-tokens/character-cards.ts';
	import { dayNumber } from '#lib/core/rules/night/night-order.ts';
	import { livingByTeam } from '#lib/core/rules/day/voting.ts';
	import { setupComplete } from '#lib/core/rules/setup/bag-plan.ts';
	import { stepNightNumbers } from '#lib/core/rules/night/night-numbers.ts';
	import {
		nominationMarks,
		characterNominationPrompts,
		type CharacterNominationPrompt
	} from '#lib/core/rules/day/nominations.ts';
	import { playedRules } from '#lib/features/modes/game-mode.ts';
	import { allowedOffScriptIn } from '#lib/features/modes/game-mode.ts';
	import { gameHasDemonBluffs } from '#lib/features/modes/bluffs.ts';
	import {
		deadKeepRule,
		nominationPrompts,
		ruleSources,
		type NominationPrompt
	} from '#lib/core/rules/rule-sources.ts';
	import DayTimer from '#lib/features/day/DayTimer.svelte';
	import BoardActionSounds from '#lib/features/sound/BoardActionSounds.svelte';
	import SoundboardLink from '#lib/features/sound/SoundboardLink.svelte';
	import PaneSeats from './hosting/PaneSeats.svelte';
	import PaneSession from './hosting/PaneSession.svelte';
	import PlayerFeedbackSection from '#lib/features/room/PlayerFeedbackSection.svelte';
	import SessionDialogs from './hosting/SessionDialogs.svelte';
	import BluffsSheet from '#lib/features/bluffs/BluffsSheet.svelte';
	import { showableBluffSets } from '#lib/features/bluffs/bluffs.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import {
		followSeating,
		isDefaultLayout,
		isRotation,
		boardAspect
	} from '#lib/ui/seating/seat-layout.ts';
	import { rememberBoard } from '#lib/ui/seating/last-board.svelte.ts';
	import { SeatArranging } from '#lib/features/board/seat-arranging.svelte.ts';
	import {
		enterSeating,
		seatingRequested
	} from '#lib/features/grimoire/seats/seating-mode.svelte.ts';
	import { BoardSizing, type BoardSizingContext } from './board-sizing.svelte.ts';
	import { ReminderDragging } from '#lib/features/board/reminder-drag.svelte.ts';
	import { markBoardShown } from '#lib/ui/board-cover.ts';
	import type { Grimoire } from './grimoire.svelte.ts';
	import { fromScript, scriptLogo } from '#lib/core/data/index.ts';
	import { officialData } from '#lib/features/characters/game-data.svelte.ts';
	import { sidePane } from '#lib/features/room/side-pane.svelte.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import { endGameRequest } from './end-game-request.svelte.ts';
	import BoardScriptDialog from './BoardScriptDialog.svelte';
	import BoardSeats from './BoardSeats.svelte';
	import BoardRules from './BoardRules.svelte';
	import CoverButton from '#lib/features/show/CoverButton.svelte';
	import { provideSeatPictures } from './seats/seat-picture.ts';
	import { ShownLook } from './shown-look.svelte.ts';
	import FairPlayNotice from '#lib/features/show/FairPlayNotice.svelte';
	import type { CoverDetails } from '#lib/features/show/CoverScreen.svelte';
	import SavantAsk from '#lib/features/savant/SavantAsk.svelte';
	import { playersDialog } from '#lib/features/room/players-dialog.svelte.ts';
	import { DAY_HASH } from '#lib/features/day/day-hash.ts';
	import SeatSheet from '#lib/features/grimoire/seats/SeatSheet.svelte';
	import SeatProfileDialog from '#lib/features/grimoire/seats/SeatProfileDialog.svelte';
	import NominationChooser from './NominationChooser.svelte';
	import ShownBluffs from './ShownBluffs.svelte';
	import ReminderBank from '#lib/features/grimoire/reminders/ReminderBank.svelte';
	import { stepFocusOf } from '#lib/features/board/reminders.ts';
	import { stepFocus } from '#lib/features/board/step-focus.svelte.ts';
	import ReminderMoveConfirm from '#lib/features/grimoire/reminders/ReminderMoveConfirm.svelte';
	import BankReminderDialog from '#lib/features/grimoire/reminders/BankReminderDialog.svelte';
	import { TrayGestures } from '#lib/features/board/tray-gestures.svelte.ts';
	import { boardTrayPlaces } from './board-tray-places.ts';
	import BoardCorner from './BoardCorner.svelte';
	import GamePaneButton from './GamePaneButton.svelte';
	import BoardPane from './hosting/BoardPane.svelte';
	import type { BesidePlacement } from '#lib/ui/layout/beside.ts';
	import LeaveGuard from './LeaveGuard.svelte';
	import BoardToolbar from './BoardToolbar.svelte';
	import DayPane from './hosting/DayPane.svelte';
	import NightOrderPane from './hosting/NightOrderPane.svelte';
	import { followGame } from './hosting/pane-follow.svelte.ts';
	import { paneTokens } from './hosting/pane-tokens.ts';
	import RuleCharacters from './RuleCharacters.svelte';
	import { storytellerName } from '#lib/features/game/storyteller-name.svelte.ts';
	import ModeMenu from '#lib/features/modes/ModeMenu.svelte';
	import NewGameSheet from '#lib/features/modes/NewGameSheet.svelte';
	import AlignmentAsk from '#lib/features/grimoire/night/AlignmentAsk.svelte';
	import type { WatchedTimer } from '#lib/features/day/watched-timer.svelte.ts';
	import ExportGameDialog from '#lib/features/history/ExportGameDialog.svelte';
	import { gameResult } from '#lib/features/room/game-result.ts';
	import { screenshotPart } from '#lib/ui/screenshot.ts';
	import { EXPORT_HASH } from '#lib/features/history/export-hash.ts';
	import GameFeedbackSheet from '#lib/features/grimoire/hosting/GameFeedbackSheet.svelte';
	import { gameAt } from '#lib/features/history/recap.ts';
	import EndGameDialogs from './EndGameDialogs.svelte';
	import GameOverMenu from './GameOverMenu.svelte';
	import StarPassPrompt from '#lib/features/grimoire/night/StarPassPrompt.svelte';
	import FirstDeathAsk from '#lib/features/grimoire/night/FirstDeathAsk.svelte';
	import DawnDuskAsks from '#lib/features/grimoire/night/DawnDuskAsks.svelte';
	import ExplosionAsk from '#lib/features/grimoire/night/ExplosionAsk.svelte';
	import ReincarnateAsk from '#lib/features/grimoire/night/ReincarnateAsk.svelte';
	import ReminderAsk from '#lib/features/grimoire/reminders/ReminderAsk.svelte';
	import {
		NightWalk,
		type NightWalkContext
	} from '#lib/features/grimoire/night/night-walk.svelte.ts';
	import { PhaseFlow } from './phase-flow.svelte.ts';
	import { SeatHints } from '#lib/features/grimoire/seats/seat-hints.svelte.ts';
	import GrimCoverActions from './GrimCoverActions.svelte';
	import type { BoardPlayerSource } from './board-player-source.ts';
	import { BoardStatus } from './board-status.svelte.ts';
	import PhaseDialogs from './PhaseDialogs.svelte';
	import ExecutionPickBar from './ExecutionPickBar.svelte';
	import NominationAsk from '#lib/features/grimoire/night/NominationAsk.svelte';
	import BoardCentreCall from '#lib/features/voice/BoardCentreCall.svelte';
	import { gameCallOf } from '#lib/features/voice/game-call.svelte.ts';

	interface Props {
		grimoire: Grimoire;
		/**
		 * Someone else's grimoire through the view-only link (Specters, Trevor 2026-10-18):
		 * nothing to share or change, and leaving needs no asking.
		 */
		watching?: boolean;
		toolbar?: boolean; // False: none, filling its box (the final grimoire's dialog, 2026-11-15).
		/** The Storyteller's day timer, on a spectator's board. */
		watchedTimer?: WatchedTimer;
		/**
		 * A watched game the room says is over (the final grimoire on a phone, Trevor
		 * 2026-10-24): its History steps through on this device only.
		 */
		over?: EndedGame;
		/**
		 * A spectator who may still look through History (an admin's Live games, Trevor
		 * 2026-10-27: "Admin should have access to history"): ⋯ opens, with only History and
		 * the app's items live.
		 */
		watchedHistory?: boolean;
	}

	let {
		grimoire,
		watching = false,
		toolbar = true,
		watchedTimer,
		over,
		watchedHistory = false
	}: Props = $props();
	/** The room's call (online play), when this board hosts one: its middle shows your face. */
	const gameCall = gameCallOf();
	/** Spectators on this game's view-only link, as the room reports them; none for a viewer. */
	const watcherCount = $derived(!watching && roomHost().code ? roomHost().watchers : 0);

	const game = $derived(grimoire.game);
	/** Characters a special rule put in play from off the script, not flagged (+1). */
	const offScriptOk = $derived(allowedOffScriptIn(game.gameId));
	// Once every tile is drawn the bag and selection are closed; seats change here instead.
	const setUp = $derived(setupComplete(game));
	const characters = $derived(grimoire.open.characters);

	let board = $state<HTMLElement>();
	// ── Where everything sits on the board (board-sizing.svelte.ts) ──
	const root = watchRootFont();
	const rootFont = $derived(root.current);
	const sizing: BoardSizing = new BoardSizing((): BoardSizingContext => ({
		game,
		characters,
		layout,
		spacedFor: watching ? grimoire.aspect : undefined,
		// Shown to a player, the board looks as it does with the night closed (Trevor, 2026-10-30);
		// beside the pane, which has the step, there is no strip to make room for.
		walking: stripShown,
		shown: () => shown,
		drag: seatArr.drag,
		rootFont
	}));
	const width = $derived(sizing.width);
	const height = $derived(sizing.height);
	const size = $derived(sizing.size);
	const chip = $derived(sizing.chip);
	const points = $derived(sizing.points);
	const boardSize = $derived(sizing.board);
	const fan = $derived(sizing.fan);
	// Measured on the next frame rather than with bind:clientWidth, so resizing the tokens
	// never re-enters the ResizeObserver callback (a "ResizeObserver loop" error).
	$effect(() => {
		if (!board) return;
		let frame = 0;
		const observer = new ResizeObserver(([entry]) => {
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(() => {
				sizing.width = entry.contentRect.width;
				sizing.height = entry.contentRect.height;
			});
		});
		observer.observe(board);
		return () => {
			cancelAnimationFrame(frame);
			observer.disconnect();
		};
	});
	const layout = $derived(grimoire.layout);
	// Today's nomination marks on the seats, while Track nominations is on.
	const seatNominationMarks = $derived(
		gameSettings.of(game.gameId).trackNominations
			? nominationMarks(game, characters)
			: () => undefined
	);
	/**
	 * The walk-through strip under the board takes this much of its height (measured, as it
	 * scales with text). Tokens are sized as if it weren't there, so starting the night only
	 * draws the seats closer together and never shrinks them (Trevor, 2026-10-23).
	 */
	const STRIP_H = '7.5rem';
	// The Token size preview in Settings draws at this board's size.
	$effect(() => void rememberBoard({ width, height, seating: game.seating, layout }));
	// Every shared grim keeps each seat at this board's place round the ring (Trevor, 2026-10-27).
	const aspect = $derived(boardAspect({ width, height }));
	$effect(() => {
		if (!watching) roomHost().showAspect(game.gameId, aspect);
	});

	/** How wide the corner may be now (BoardCorner). */
	let corner = $state(0);
	/**
	 * Night order numbers for the tokens' leaf badges (Theme > Board and Character tokens, Trevor
	 * 2026-10-17): this game's nights, counting characters only, so they match the night list.
	 * A dead player's character drops out and the rest renumber (Trevor, 2026-10-17), except
	 * an ability set off by dying on the night of the death (the Ravenkeeper's).
	 */
	/** Since dawn: changed characters (woken tonight), who died (Godfather) and who was revived. */
	const today = $derived({
		changes: changedCharacters(grimoire.open.session.log, game),
		died: diedToday(grimoire.open.session.log, game),
		revived: revivedToday(grimoire.open.session.log)
	});

	/** The game's special rules, with its mode's own rule parts first (playedRules). */
	const gameRules = $derived(playedRules(game.gameId));
	/** The game's rule sources: its Fabled and Loric in play, then its mode and rules (M61e). */
	const sources = $derived(ruleSources(game, characters, gameRules));
	/**
	 * Who has an ability under a rule source, when one changes it (The Phantom Detectives:
	 * the dead keep theirs, living Townsfolk have none).
	 */
	const abilitiesRule = $derived(deadKeepRule(sources));
	/** Who died and who was revived since the New day (`tonightFromLog`). */
	const sinceNewDay = $derived.by(() => {
		const log = grimoire.open.session.log;
		return tonightFromLog(log, game, characters, officialData.current, today, gameRules);
	});
	const wakes = (step: NightStep): boolean =>
		stepWakes(game, step, characters, { abilitiesRule, ...sinceNewDay });
	const nightNumbers = $derived.by(() => {
		const data = officialData.current;
		if (!data || preferences.current.tokenAppearance.nightLeaves !== 'numbers') return undefined;
		const counts = wakes;
		return {
			first: stepNightNumbers(
				boardNightSteps(game, characters, 'first', data, today, gameRules),
				counts
			),
			other: stepNightNumbers(
				boardNightSteps(game, characters, 'other', data, today, gameRules),
				counts
			)
		};
	});

	// ── Dragging reminders (reminder-drag.svelte.ts) ──
	let moveConfirm = $state<ReturnType<typeof ReminderMoveConfirm>>();
	let bank = $state<ReturnType<typeof ReminderBank>>();
	/**
	 * What the bank and the board's tokens do with a finger, the same code as a player's tray
	 * (tray-gestures.svelte.ts); the token in hand is its `hand` (Trevor, 2026-10-30).
	 */
	const gestures: TrayGestures = new TrayGestures(() =>
		boardTrayPlaces(() => ({
			grimoire,
			board,
			remDrag,
			confirm: moveConfirm,
			hint: (item, target) => bank?.hint(item, target)
		}))
	);
	const hand = gestures.hand;
	const tokens = paneTokens(gestures, () => bank); // A day row's, from the pane (pane-tokens.ts).
	const remDrag: ReminderDragging = new ReminderDragging(
		() => ({ game, characters, points, size, board: boardSize }),
		() => gestures
	);
	const dragOrigin = $derived(remDrag.origin);
	const heldDrag = $derived(remDrag.held);

	// ── Arranging seats (seat-arranging.svelte.ts) ──
	const seatArr: SeatArranging = new SeatArranging(() => ({
		table: grimoire,
		seating: game.seating,
		layout,
		points,
		size,
		board: boardSize,
		element: board
	}));
	const shown = $derived(seatArr.shown);
	onMount(() => {
		if (seatingRequested(game.gameId)) enterSeating(seatArr); // From Character selection.
	});
	/**
	 * The seat picked up by a hold (Trevor, 2026-10-26): it lifts and the rest of the board
	 * darkens, so it is plain the seat can now be dragged.
	 */
	const heldSeat = $derived(seatArr.arranging ? undefined : seatArr.drag?.seatId);

	// Rotating moves the players, not the places: a hand-placed spot or a gap stays where it
	// is and whoever now sits there takes it. Also after History restores a rotation.
	let lastSeating: readonly SeatId[] = [];
	$effect(() => {
		const seating = game.seating;
		if (isRotation(lastSeating, seating) && !isDefaultLayout(grimoire.layout))
			grimoire.setLayout(followSeating(grimoire.layout, lastSeating, seating));
		lastSeating = seating;
	});
	// ── Seat sheet ──
	let sheetOpen = $state(false);
	let selected = $state<SeatId | undefined>();
	function openSeat(seatId: SeatId) {
		selected = seatId;
		sheetOpen = true;
	}
	// A player's avatar mark opens their profile (Trevor, 2026-10-28).
	let profileOpen = $state(false);
	let profileSeat = $state<SeatId | undefined>();
	function openProfile(seatId: SeatId) {
		profileSeat = seatId;
		profileOpen = true;
	}
	/**
	 * A spectator reads, never changes (Trevor, 2026-10-19): a seat opens its character's
	 * details, as a Fabled or Loric does, not the seat sheet.
	 */
	function readCharacter(id: CharacterId | undefined) {
		const character = id ? characters.get(id) : undefined;
		if (!character) return;
		rules?.details(character);
	}

	// ── Notes: the game's and every player's, on Notes (Trevor, 2026-11-19) ──
	/**
	 * A seat's mark opens Notes at that player's notes, or, while they have sent messages not yet
	 * read, their row on Players with the messages. The seat's ⋯ Notes always opens Notes.
	 * After the tap's click, so it doesn't land in the field.
	 */
	function editNote(seatId: SeatId, fromMark = false) {
		// Beside the board, the pane is under no sheet: the seat's sheet steps aside for it.
		if (paneAt) sheetOpen = false;
		const host = roomHost();
		const member = host.code ? host.members.find((m) => m.seatId === seatId) : undefined;
		const messages = fromMark && !!member && host.inbox.waitingFrom(member.memberId).count > 0;
		setTimeout(() => playersDialog[messages ? 'showPlayer' : 'showSeat'](seatId));
	}
	/** A tap on a seat: its avatar opens the profile, its note and gavel their own asks. */
	function tapSeat(seatId: SeatId, part?: 'note' | 'nominate' | 'avatar') {
		if (part === 'avatar') openProfile(seatId);
		else if (watching) readCharacter(game.seats[seatId]?.characterId);
		else if (part === 'note') editNote(seatId, true);
		else if (part === 'nominate') askNomination(seatId);
		else openSeat(seatId);
	}
	/**
	 * A token on the board tapped: held, as one from the bank is (Trevor, 2026-10-30), for the
	 * seat (or bank) tapped next. With no bank (the game over), or watching, its own dialog.
	 */
	function holdReminder(reminderId: ReminderId, from?: SeatId) {
		if (bank && !watching) hand.toggle({ kind: 'placed', reminderId, from });
		else showReminder(reminderId);
	}
	function showReminder(reminderId: ReminderId) {
		// After the tap's click, so it doesn't land on what opens under the finger.
		setTimeout(() => hand.showAbout({ kind: 'placed', reminderId }));
	}
	// A removed (or undone) seat closes its sheet.
	$effect(() => {
		if (selected !== undefined && !game.seats[selected]) sheetOpen = false;
	});

	// ── Placing a new seat: the Storyteller taps where it goes (Trevor, 2026-10-16) ──
	/** Add late player over the board: its ⋯ item until Start game. */
	let latePlayer = $state<ReturnType<typeof LateSeatOnBoard>>();
	let placing = $state<((position: number) => void) | undefined>();
	/** Seats already placed but not added yet (late players), shown at their spots. */
	let pendingSeats = $state<readonly { position: number; name: string }[]>([]);
	function startPlacing(
		add: (position: number) => void,
		pending: readonly { position: number; name: string }[] = []
	) {
		placing = add;
		// No hint over the board: it covers where the Storyteller is about to tap (Trevor,
		// 2026-11-02); the spots between neighbours show where a seat can go.
		pendingSeats = pending;
	}
	/** One spot between each pair of neighbours; the one after the last seat wraps round. */
	const placeSpots = $derived(
		placing
			? shown.map((p, i) => {
					const next = shown[(i + 1) % shown.length];
					const name = (k: number) =>
						game.seats[game.seating[k]].playerName ?? t('common.seat', { number: k + 1 });
					return {
						position: i + 1,
						at: { x: (p.x + next.x) / 2, y: (p.y + next.y) / 2 },
						label: `Place between ${name(i)} and ${name((i + 1) % shown.length)}`,
						pending: pendingSeats.filter((p) => p.position === i + 1).map((p) => p.name)
					};
				})
			: []
	);
	/** The seat just appears (Trevor, 2026-10-16); with a room open, Travellers choose follows. */
	// The seat just appears; a mid-game one is not in play, and its empty token asks whether it
	// is a Traveller once someone sits there (Trevor, 2026-11-02).
	const onAddSeat = () => startPlacing((p) => void grimoire.addSeat(p));
	function placeAt(position: number) {
		const add = placing;
		placing = undefined;
		add?.(position);
	}

	// ── The reminder bank under the board (Trevor, 2026-10-16): setup suggestions until they
	// are all placed (or the first day starts), then every reminder left; the seats it marks. ──
	const hints = new SeatHints(() => ({
		grimoire,
		game,
		characters,
		dragged: dragOrigin?.reminder,
		holders: nw.holders
	}));
	// The setup flow's last step lands here with its setup reminders in the bank.
	onMount(() => {
		// History's Export opens the board first, so the picture is the board (Trevor, 2026-10-26).
		if (location.hash === EXPORT_HASH) {
			exportOpen = true;
			replaceState(resolve('/grimoire/[gameId]', { gameId: game.gameId }), {});
			return;
		}
		if (location.hash === DAY_HASH) {
			sidePane.show('day');
			replaceState(resolve('/grimoire/[gameId]', { gameId: game.gameId }), {});
			return;
		}
		if (location.hash !== REMINDERS_HASH) return;
		replaceState(resolve('/grimoire/[gameId]', { gameId: game.gameId }), {});
	});

	/** This game's ending, if it has ended (End game below). */
	let endedRead = $state(0);
	const ended = $derived(over ?? (void endedRead, endedGames.read()[game.gameId]));
	/**
	 * Tokens are still to be handed out (Trevor, 2026-10-19: "if there are tokens still in the
	 * bag ... it should be Set Up"): no character chosen yet, or a bag not fully drawn. The
	 * bank's end cell says Set up until then. Characters put on seats by hand, with no bag,
	 * leave Start game there, so a game with empty seats can still start (warn, never lock).
	 */
	const showSetup = $derived(
		// Never while looking back through History (Trevor, 2026-10-18): it is read-only.
		!ended &&
			!grimoire.open.viewOnly &&
			!setUp &&
			// Arranging or placing a token keeps Set up, disabled (Trevor, 2026-10-22: arranging
			// turned it into Start game).
			(Object.keys(game.bag?.tiles ?? {}).length > 0 ||
				!game.seating.some((id) => game.seats[id].characterId !== undefined))
	);
	let bluffsOpen = $state(false);
	// End game asked for from the day (the Fiddle contest) opens over the board: a phone's pane
	// steps aside.
	$effect.pre(() => void (endGameRequest.pending && sidePane.hide()));
	/** The Savant sheet and the question offering it before Dawn. */
	let savant = $state<SavantAsk>();
	// ── Assisted night order (Trevor, 2026-10-16): night-walk.svelte.ts ──
	// Typed, as seat sizes depend on whether the walk-through is open.
	const nw: NightWalk = new NightWalk((): NightWalkContext => ({
		grimoire,
		game,
		characters,
		data: officialData.current,
		today,
		rules: gameRules,
		wakes,
		ended: !!ended,
		busy: seatArr.arranging || !!placing,
		hand,
		bank
	}));
	/** What a recorded nomination sets off under the game's rules (The Warrens, The Djinn's Bargain). */
	let nominationAsks = $state<(NominationPrompt | CharacterNominationPrompt)[]>([]);
	/** What a recorded nomination sets off: the game's special rules, then characters' abilities. */
	function nominated(nomination: { nominator: SeatId; nominee: SeatId }) {
		nominationAsks = [
			...nominationPrompts(
				grimoire.game,
				nomination,
				ruleSources(grimoire.game, characters, gameRules),
				characters
			),
			...characterNominationPrompts(grimoire.game, nomination, characters)
		];
	}
	/**
	 * The seat whose nomination marks were tapped: who did they nominate? A player who may
	 * not nominate (the dead) is asked who nominated them instead.
	 */
	let nominatingFrom = $state<{ seatId: SeatId; side: 'made' | 'received' }>();
	function askNomination(seatId: SeatId) {
		const made = seatNominationMarks(seatId)?.made;
		nominatingFrom = { seatId, side: made === undefined ? 'received' : 'made' };
	}

	// ── From one phase to the next: the bank's button and what it asks (phase-flow.svelte.ts) ──
	const flow = new PhaseFlow(() => ({
		grimoire,
		game,
		characters,
		nw,
		showSetup,
		ended: !!ended,
		busy: seatArr.arranging || !!placing,
		setDayOpen: (open) => (open ? sidePane.show('day') : sidePane.hide()),
		closeSeat: () => (sheetOpen = false),
		notStarted: phaseNow.kind === 'setup',
		hand,
		started: () => status.started(),
		askSavant: (next) => (savant ? savant.ask(next) : next())
	}));

	// ── End game (Trevor, 2026-10-16): the game moves to History ──
	// The Storyteller stays on the board, which says the game is over (Trevor, 2026-10-17).
	// The live room stays open and tells its phones the game is over, so the table can see the
	// finished grimoire and play again in the same room (plan R1, R4, R5).
	let endOpen = $state(false);
	$effect(() => {
		const over = ended && {
			...(ended.winner ? { winner: ended.winner } : {}),
			...(ended.reason ? { reason: ended.reason } : {})
		};
		if (!watching) roomHost().setEnded(game.gameId, over || undefined);
	});
	// Phones in the room get the game's name-free result page to share (plan R4).
	$effect(() => {
		if (watching || !ended || !roomHost().code) return;
		const gameId = game.gameId;
		void untrack(exportGame)
			.then(gameResult)
			.then((id) => roomHost().setResult(gameId, id))
			// Offline: the phones get no link, and their Share result stays off.
			.catch(() => undefined);
	});
	// A finished game can be saved as a recap (Trevor, 2026-10-19), as it was when it ended.
	let exportOpen = $state(false);
	/** Players' feedback on the finished game, saved on this device (Trevor, 2026-10-25). */
	let feedbackOpen = $state(false);
	/** Where Game notes and Players show beside the board (plan M86), if they can. */
	let paneAt = $state<BesidePlacement>();
	$effect(() => void (paneAt && (sizing.timerW = sizing.timerH = 0))); // The toolbar's, beside.
	const keepTimer = () => !ended || !sizing.timerW; // Game over takes its room: no seat moves.
	/** Export's picture: the board and its game info only (Trevor, 2026-10-26, 2026-11-01). */
	let grimoireEl = $state<HTMLElement>();
	const capture = (type?: 'image/png' | 'image/jpeg') => {
		if (!grimoireEl || !board) throw new Error('the board is not shown');
		return screenshotPart(grimoireEl, board, type);
	};
	const exportGame = async () => {
		const session = grimoire.open.session;
		const cursor = grimoire.open.savedCursor;
		return {
			game: gameAt(session.log.entries, cursor) ?? game,
			entries: session.log.entries,
			cursor,
			characters,
			winner: ended?.winner,
			reason: ended?.reason
		};
	};
	// Reopening puts it back in Join game.
	let reopenOpen = $state(false);
	const endedText = $derived(
		ended?.winner === 'good'
			? 'Good won'
			: ended?.winner === 'evil'
				? 'Evil won'
				: 'Winner not recorded'
	);
	/** Share grim (R5) while the room is connected, and changing or stopping it (2026-11-16). */
	const shareGrim = $derived(
		!watching && roomHost().status === 'open' && roomHost().ended?.gameId === game.gameId
			? {
					shared:
						roomHost().revealed?.gameId === game.gameId ? roomHost().revealed?.choices : undefined,
					share: (choices: ShareChoices) =>
						roomHost().reveal(grimoire.open, choices) || toast(t('room.shareGrim.failed')),
					stop: () => roomHost().unreveal(game.gameId) || toast(t('room.shareGrim.failed'))
				}
			: undefined
	);
	/** The day timer is always on the board until the game ends (Trevor, 2026-10-17). */
	const showTimer = $derived(!ended);
	// A new day resets the day timer to the time per living player (Trevor, 2026-10-19).
	$effect(() => {
		const day = `${game.gameId}:${dayNumber(game)}`;
		untrack(() => liveDayTimer.newDay(day, livingByTeam(game).alive));
	});

	// A Traveller's alignment by draw, kept here: setting it ends the step that opened it.
	let drawFor = $state<SeatId | undefined>();
	let drawOpen = $state(false);
	function onDraw(seatId: SeatId) {
		drawFor = seatId;
		drawOpen = true;
	}

	$effect(() => markBoardShown()); // Sheets and dialogs over it blur the board (Trevor, 2026-10-23).

	// ── Share: one screen, the room's join code, QR and link (Trevor, 2026-10-18). Phones
	// that join get the script, never anything from the game but names and deaths. ──
	let phonesOpen = $state(false);
	// Back to town on the day timer, on the board and in the day (Trevor, 2026-11-01), whatever
	// it shows (2026-11-02); disabled only on a spectator's board and once the game is over.
	const town = $derived({
		can: !watching && !ended,
		called: roomHost().playersPhase(game.gameId)?.kind === 'town'
	});
	// ── The players' copy of the script ──
	let scriptOpen = $state(false);
	const loadedScript = $derived(
		officialData.current ? fromScript(game.script, officialData.current).script : undefined
	);
	// A report sent from the board carries the game's script, never the game (Trevor, 2026-10-22).
	offerScriptToReports(() => loadedScript);
	const boardLogo = $derived(loadedScript && scriptLogo(loadedScript));
	provideSeatPictures(() => (watching ? grimoire : undefined));
	const secret = $derived(watching && !ended); // Nothing is secret once it is over (2026-11-15).
	const lookNow = new ShownLook(() => ({ grimoire, watching }));
	/** The board shown to a player who looks at the Grimoire, from their night step. */
	let showingGrim = $state(false);
	/** ⋯'s New game, which asks to end this game first (Trevor, 2026-10-26). */
	let newGameSheet = $state<NewGameSheet>();
	// ── Info tokens: the cards shown to players, one tap from the toolbar ──
	let infoOpen = $state(false);
	let infoSheet = $state<ReturnType<typeof InfoTokensSheet>>();
	/** Where closing the info sheet goes back to, when something other than the toolbar opened it. */
	let infoReturn: (() => void) | undefined;
	const infoCharacters = $derived(infoSheetCharacters(game, characters));
	// "These characters are not in play" shows a bluff set (Trevor, 2026-10-16).
	const infoBluffSets = $derived(showableBluffSets(game, characters));
	// ── The corner and the phones: where the game is up to (board-status.svelte.ts) ──
	const status = new BoardStatus(() => ({
		grimoire,
		game,
		characters,
		ended,
		watching,
		watchers: watcherCount
	}));
	const startedAt = $derived(status.startedAt);
	const phaseNow = $derived(status.now);
	/** The walk-through strip under the board: a phone's; beside the board the pane has the step. */
	const stripShown = $derived(!!nw.walk && !ended && !paneAt && !showingGrim);
	followGame(nw, () => phaseNow.kind === 'night');
	// Starting the day timer while it is still night asks to start the day (Trevor, 2026-11-16:
	// Storytellers often skip End night when little changed).
	let startDayOpen = $state(false);
	let startTimer: (() => void) | undefined;
	const askStartDay = $derived(
		!watching && phaseNow.kind === 'night'
			? (start: () => void) => {
					startTimer = start;
					startDayOpen = true;
				}
			: undefined
	);
	const phase = $derived(status.text);
	const cornerInfo = $derived(status.corner);
	// One source for the players' screen, whichever way the Storyteller opens it.
	const playerView: BoardPlayerSource = $derived({
		game,
		script: loadedScript,
		logo: boardLogo,
		room: watching ? undefined : roomHost().code,
		characters,
		layout: { ...layout, aspect },
		corner: cornerInfo,
		...lookNow.shown,
		pictureRoom: watching ? grimoire.room : undefined,
		watched: watching ? (grimoire.watched ?? {}) : undefined
	});
	// Always shown, unless the script itself asks not to (Trevor, 2026-10-23: "always show
	// script name and author on board, remove as an option").
	const showTitle = $derived(!game.script.meta?.hideTitle);
	/** What the grim cover shows: nothing from the grimoire (Trevor, 2026-10-26). */
	const coverDetails = $derived<CoverDetails>({
		logo: boardLogo || undefined,
		name: game.script.meta?.name || undefined,
		hideTitle: !showTitle,
		author: showTitle ? game.script.meta?.author : undefined,
		storyteller: game.storytellerName?.trim() || undefined,
		phase
	});
	// The corner name hidden (switched off, or no room beside the seats) puts Game info on the
	// ⋯ menu, so a mode's actions stay in reach; otherwise only the corner has it (Trevor,
	// 2026-10-19: "remove game info and storyteller" from the menu).
	const cornerHidden = $derived(
		!(showTitle && game.script.meta?.name) || (width > 0 && corner < 2 * rootFont)
	);
	let modeMenuOpen = $state(false);
	// The game's Storyteller is the Profile's name (Trevor, 2026-10-30: "All connected to
	// profile name"), kept in step while the game is in play, so a rename in the Profile reaches
	// the corner, the room and History. A finished game keeps the name it ended with.
	$effect(() => {
		const name = storytellerName.current;
		if (watching || watchedHistory || ended) return;
		if (name === (game.storytellerName ?? '')) return;
		untrack(() => grimoire.run({ type: 'SetStorytellerName', name }));
	});

	// ── Fabled and Loric: their dialogs (RuleCharacters) ──
	let rules = $state<ReturnType<typeof RuleCharacters>>();
</script>

<!-- The Seating mode's bar, in the bank's token row (Trevor, 2026-10-31). -->

{#snippet ruleTokens(tokenSize: number)}
	<BoardRules
		{game}
		{characters}
		{tokenSize}
		{chip}
		disabled={seatArr.arranging}
		lifted={remDrag.drag?.reminderId}
		onShow={(id, kind) => (id ? rules?.show(id) : rules?.showAll(kind))}
		onShowAbility={(via) => rules?.showAbility(via)}
		onHeldTap={(id) => holdReminder(id)}
		onHeldDrag={watching ? undefined : (id, x, y, end) => remDrag.move(id, undefined, x, y, end)}
		onCancel={() => remDrag.cancel()}
	/>
{/snippet}

{#if !toolbar}{@render boardBody()}{:else}<BoardPane
		{grimoire}
		{watching}
		hidden={showingGrim}
		bind:beside={paneAt}
		day={dayPane}
		night={watching ? undefined : nightPane}
		bluffs={gameHasDemonBluffs(game.gameId)}
		seats={watching ? undefined : seatsView}
		session={sessionView}>{@render boardBody()}</BoardPane
	>{/if}
{#snippet boardBody()}
	<div class="grimoire" class:fill={!toolbar} bind:this={grimoireEl}>
		<!-- The strip's share of the board's height, to size tokens without it (sizingHeight). -->
		<div
			class="strip-measure"
			aria-hidden="true"
			style:--strip-h={STRIP_H}
			bind:clientHeight={sizing.stripReserve}
		></div>
		<GameBackdrop
			{game}
			logo={boardLogo || undefined}
			watched={watching ? { look: grimoire.look, room: grimoire.room } : undefined}
			onlook={lookNow.share}
		/>
		{#if toolbar}<BoardToolbar
				{grimoire}
				{watching}
				{seatArr}
				placing={!!placing}
				onCancelPlacing={() => (placing = undefined)}
				{onAddSeat}
				showing={showingGrim}
				onStopShowing={() => {
					showingGrim = false;
					nw.guideOpen = true;
				}}
				onInfo={() => (infoOpen = true)}
				onScript={() => (scriptOpen = true)}
				onShare={() => (phonesOpen = true)}
			>
				<!-- The grim cover beside ☰, never in a menu (Trevor, 2026-10-26); a spectator's too. -->
				{#snippet timer()}{#if paneAt}{@render toolbarTimer()}{/if}{/snippet}
				{#snippet lead()}
					<CoverButton
						gameId={game.gameId}
						details={coverDetails}
						timer={coverTimer}
						actions={watching ? undefined : coverActions}
						outlined
					/>
					<GamePaneButton />
				{/snippet}
			</BoardToolbar>{/if}

		<div
			class="board"
			class:arranging={seatArr.arranging}
			class:holding={heldSeat !== undefined}
			class:walking={stripShown}
			class:ended={!!ended}
			class:showing={showingGrim}
			inert={showingGrim}
			style:--tray-h="{chip + 30}px"
			style:--strip-h={stripShown ? STRIP_H : undefined}
			style:--name-scale={boardLooks.current.nameSize}
			style:--name-offset={boardLooks.current.nameOffset}
			bind:this={board}
		>
			<!-- The script's logo, or its name, faint behind the seats (Trevor, 2026-10-18, 10-27). -->
			{#if lookNow.logoOpacity !== undefined}
				<BoardLogo
					src={boardLogo || undefined}
					name={showTitle ? game.script.meta?.name : undefined}
					opacity={lookNow.logoOpacity}
					height={sizing.sizingHeight > 0
						? `${Math.round(0.42 * sizing.sizingHeight)}px`
						: undefined}
				/>
			{/if}
			<!-- The call's middle (online play, On the seats): the Storyteller's own face, with
			     their microphone and camera on it. -->
			{#if gameCall?.call && !watching}<BoardCentreCall call={gameCall.call} />{/if}
			<BoardSeats
				{grimoire}
				{shown}
				{fan}
				{size}
				{chip}
				{boardSize}
				{seatArr}
				{remDrag}
				{hints}
				{nw}
				{watching}
				{offScriptOk}
				{nightNumbers}
				nominations={seatNominationMarks}
				{heldSeat}
				{heldDrag}
				heldReminder={hand.placed}
				{placeSpots}
				onPlace={placeAt}
				onSeat={tapSeat}
				onReminder={(seatId, id) => holdReminder(id, seatId)}
				onLooseReminder={(id) => holdReminder(id)}
				executionPick={flow.picking ? flow : undefined}
			/>
			<!-- On a phone, tonight's step under the board; beside the board the pane has it. -->
			{#if nw.walk && !ended && !paneAt}
				<NightStrip
					{grimoire}
					steps={nw.steps}
					night={nw.walk.night}
					index={nw.walk.index}
					onIndex={(index) => nw.walk && (nw.walk = { ...nw.walk, index })}
					onPastEnd={() => flow.endHint++}
					asleepBy={nw.asleepRule}
					emptySeatBy={nw.emptySeatRule}
					attack={nw.attack}
					onOpen={(step) => {
						if (!nw.walk) return;
						nw.guided = { step, night: nw.walk.night };
						nw.guideOpen = true;
					}}
					onClose={() => (nw.walk = undefined)}
				/>
			{/if}
			{#if ended}
				<HistoryStrip {grimoire} />
			{:else}
				<ReminderBank
					bind:this={bank}
					{gestures}
					{grimoire}
					{board}
					size={chip}
					focus={nw.walk && nw.step ? stepFocusOf(nw.step, nw.walk.night, characters) : undefined}
					focusMode={stepFocus.current.mode}
					onHints={(h) => (hints.tray = h)}
					run={flow.run}
					disabled={watching}
				>
					{#if flow.picking}<ExecutionPickBar {flow} {game} {characters} />{/if}
				</ReminderBank>
				{#if showingGrim}<ShownBluffs {grimoire} size={chip} />{/if}
			{/if}
			<!-- Measures the tap target, the height every reminder takes on the board. -->
			<span class="tap-probe" aria-hidden="true" bind:clientHeight={sizing.tapPx}></span>
			{#if boardRuleCount(game) > 0}
				{@const tokenSize = Math.max(sizing.tapPx, Math.round(size * 0.5))}
				<div class="rules-edge" bind:clientWidth={sizing.edgeW} bind:clientHeight={sizing.edgeH}>
					{@render ruleTokens(tokenSize)}
				</div>
			{/if}
			<BoardCorner
				{game}
				{watching}
				corner={cornerInfo}
				gamePhase={phase}
				fitRoom={sizing.fitCorner}
				{width}
				{rootFont}
				{startedAt}
				endedAt={ended?.endedAt}
				editable
				onShare={() => (phonesOpen = true)}
				bind:titleW={sizing.titleW}
				bind:titleH={sizing.titleH}
				bind:room={corner}
			></BoardCorner>
			<!-- A spectator is reminded the whole time they watch (Trevor, 2026-10-28). -->
			{#if secret}<div class="fair-play"><FairPlayNotice kind="secret" short /></div>{/if}
			<!-- A phone's timer in the board's corner (Trevor, 2026-11-19: "closest to A"). -->{#if toolbar && !paneAt}<div
					class="board-timer"
					bind:clientWidth={() => sizing.timerW, (w) => keepTimer() && (sizing.timerW = w)}
					bind:clientHeight={() => sizing.timerH, (h) => keepTimer() && (sizing.timerH = h)}
				>
					{@render toolbarTimer()}
				</div>{/if}
		</div>
	</div>
{/snippet}

{#if !watching}
	<!-- Sounds for the Storyteller's actions (plan U7). -->
	<BoardActionSounds
		now={{
			phase: phaseNow.kind,
			executions: game.today.entries.filter((entry) => entry.kind === 'execution').length,
			ended: !!ended
		}}
	/>
	<SoundboardLink />
	<SessionDialogs />
{/if}

{#snippet seatsView()}
	<PaneSeats {grimoire} {seatArr} {onAddSeat} onAddRule={() => rules?.add()} />
{/snippet}
{#snippet playerFeedback()}<PlayerFeedbackSection game={grimoire.open} ended />{/snippet}
{#snippet sessionView()}
	<PaneSession
		{watching}
		gameInfo={cornerHidden}
		ended={!!ended}
		onGameInfo={() => (modeMenuOpen = true)}
		onCharacterSelection={startedAt === undefined && !setUp && !ended
			? () => goto(resolve('/grimoire/[gameId]/setup', { gameId: game.gameId }))
			: undefined}
		onLatePlayer={startedAt === undefined && setUp && game.pastDays.length === 0 && !ended
			? () => latePlayer?.start()
			: undefined}
		onReopen={() => (reopenOpen = true)}
		newGame={newGameSheet}
		onEnd={() => (endOpen = true)}
		feedback={ended && !watching ? playerFeedback : undefined}
	/>
{/snippet}
{#if !watching}<NewGameSheet
		bind:this={newGameSheet}
		{game}
		started={startedAt !== undefined}
		ended={!!ended}
	/>{/if}

<ModeMenu
	{game}
	bind:open={modeMenuOpen}
	editable={!watching}
	{startedAt}
	endedAt={ended?.endedAt}
	{phase}
	{watcherCount}
	onShare={watching ? undefined : () => (phonesOpen = true)}
/>
<ReminderMoveConfirm bind:this={moveConfirm} {grimoire} />
<BankReminderDialog
	{grimoire}
	{hand}
	{watching}
	onRemove={(id) => moveConfirm?.requestReturn(id)}
/>
<AlignmentAsk {grimoire} />
<StarPassPrompt {grimoire} active={!ended && !grimoire.open.viewOnly} />
<FirstDeathAsk {grimoire} />
<DawnDuskAsks {grimoire} />
<ExplosionAsk {grimoire} />
<ReincarnateAsk {grimoire} />
<NominationAsk {grimoire} bind:asks={nominationAsks} />
<EndGameDialogs
	{grimoire}
	{ended}
	{endedText}
	{phase}
	bind:endOpen
	bind:reopenOpen
	onChange={() => (endedRead += 1)}
/>

<InfoTokensSheet
	bind:this={infoSheet}
	bind:open={infoOpen}
	characters={infoCharacters}
	inPlay={charactersInPlay(game)}
	bluffSets={infoBluffSets}
	onChooseBluffs={() => {
		infoReturn = undefined;
		bluffsOpen = true;
	}}
	onclose={() => {
		const back = infoReturn;
		infoReturn = undefined;
		back?.();
	}}
/>

<ReminderAsk {grimoire} />
<PhaseDialogs {flow} {game} {characters} notStarted={phaseNow.kind === 'setup'} />

<LeaveGuard {game} {watching} />

<SeatSheet
	bind:open={sheetOpen}
	{grimoire}
	seatId={selected}
	onDraw={(id) => {
		sheetOpen = false;
		onDraw(id);
	}}
	onNotes={(id) => editNote(id)}
	onReminder={showReminder}
	onNominated={nominated}
	onExecute={(seatId) => flow.executeFromSeat(seatId)}
/>

<SeatProfileDialog bind:open={profileOpen} {game} seatId={profileSeat} />

<!-- The board's nomination marks: who did this player nominate? (Trevor, 2026-10-23) -->
<NominationChooser {grimoire} {characters} bind:asking={nominatingFrom} onNominated={nominated} />

{#if !watching}<LateSeatOnBoard bind:this={latePlayer} {grimoire} place={startPlacing} />{/if}

<ExportGameDialog bind:open={exportOpen} load={exportGame} {capture} />
{#if !watching}
	<GameFeedbackSheet bind:open={feedbackOpen} {game} />
{/if}

<BoardScriptDialog bind:open={scriptOpen} {...playerView} testid="script-scroll" />

<!-- Over the board, so the Storyteller never leaves the game (Trevor, 2026-10-17). -->
<Dialog bind:open={phonesOpen} title={t('room.title')} size="full" shownToPlayers>
	<RoomPanel game={grimoire.open} />
</Dialog>

<SavantAsk bind:this={savant} {grimoire} />
<ConfirmDialog
	bind:open={startDayOpen}
	title={t('day.startDay')}
	onConfirm={() => flow.endNight(() => startTimer?.())}
/>
<AlignmentDraw bind:open={drawOpen} {grimoire} seatId={drawFor} />

<BluffsSheet
	bind:open={bluffsOpen}
	{game}
	{characters}
	readOnly={watching}
	dispatch={(command) => grimoire.open.run(command)}
/>

<RuleCharacters bind:this={rules} {grimoire} {watching} onReminder={showReminder} />

{#snippet dayPane()}
	<DayPane
		{grimoire}
		{tokens}
		{town}
		onExecute={(seatId, cause) => flow.executeForMadness(seatId, cause)}
		onSavant={(seatId) => savant?.show(seatId)}
	/>
{/snippet}

{#snippet nightPane()}
	{#if nw.walk && !ended}
		<GuidedStep
			{grimoire}
			step={nw.guidedStep}
			night={nw.guided?.night ?? nw.walk.night}
			steps={nw.guidedSteps}
			onStep={(step) => nw.open(step)}
			onNext={() => nw.next() || flow.endHint++}
			onEndNight={() => (flow.endNightOpen = true)}
			walkNotes={{ asleepBy: nw.asleepRule, emptySeatBy: nw.emptySeatRule, attack: nw.attack }}
			onStop={() => (nw.walk = undefined)}
			onInfoTokens={(token, filled) => {
				// A card the step's text names opens over the step, which stays as it is.
				if (token && infoSheet) return infoSheet.openWith(token, filled);
				infoReturn = undefined;
				infoOpen = true;
			}}
			onChooseBluffs={() => (bluffsOpen = true)}
			onShowGrimoire={() => (showingGrim = true)}
			onPlace={(reminder, at) => nw.placeOnBoard(reminder, at)}
			onDrag={tokens.drag}
			onClose={() => sidePane.hide()}
			{onDraw}
		/>
	{:else}
		<NightOrderPane walk={nw} setup={phaseNow.kind === 'setup'} />
	{/if}
{/snippet}

<!-- The day timer, the toolbar's last button (Trevor, 2026-11-18: "i like it in the very top"),
     Back to town at its front. Game over takes its place once the game ends (2026-11-15). -->
{#snippet toolbarTimer()}
	<span class="toolbar-timer">
		<!-- Once the game ends the timer keeps its room, unseen, under Game over. -->
		<span class="timer-slot" class:gone={!showTimer} inert={!showTimer} data-screenshot="skip">
			<DayTimer
				{...timerFacts(game, characters)}
				variant="compact"
				readOnly={watching || !showTimer}
				shown={watchedTimer}
				{town}
				beforeStart={askStartDay}
			/>
		</span>
		{#if ended}
			<span class="game-over-slot">
				<GameOverMenu
					winner={ended.winner}
					text={endedText}
					{watching}
					onExport={() => (exportOpen = true)}
					onFeedback={watching ? undefined : () => (feedbackOpen = true)}
					{shareGrim}
				/>
			</span>
		{/if}
	</span>
{/snippet}

{#snippet coverActions()}<GrimCoverActions view={playerView} />{/snippet}

{#snippet coverTimer()}
	<!-- The same timer as the board's, Back to town at its front (Trevor, 2026-11-03). -->
	{#if showTimer}<DayTimer
			{...timerFacts(game, characters)}
			variant="compact"
			{town}
			beforeStart={askStartDay}
		/>{/if}
{/snippet}

<style>
	/* Start game's question: the setup reminders still to place (Trevor, 2026-10-20). */
	.grimoire {
		/* Its own layer, so the backdrop sits behind the toolbar and board, not the page. */
		position: relative;
		isolation: isolate;
		display: flex;
		flex-direction: column;
		/* Fills the screen: a game hides the sidebar (route data). */
		/* Or, over its pane on an upright tablet, the share BoardPane gives it. */
		height: var(--panel-room, var(--board-room));
		min-height: calc(20 * var(--u));
	}
	/* The board page's scroll lock is in GrimoirePage: a board inside a scrolling page (the
	   final grimoire on a phone, Public Town) leaves that page free to scroll. */
	/* Mirrors the corner's script name, bottom right above the reminder bank, with the same
	   halo and no band (Trevor, 2026-10-28). */
	.fair-play {
		position: absolute;
		right: var(--edge-right, var(--space-1));
		bottom: var(--edge-bottom, var(--space-1));
		z-index: var(--z-above);
		max-width: 40%;
		text-shadow: 0 0 0.3em var(--surface);
		pointer-events: none;
	}
	.strip-measure {
		position: absolute;
		visibility: hidden;
		pointer-events: none;
		/* What .board.walking adds to the bottom margin. */
		height: calc(var(--strip-h) + var(--space-2));
	}
	.board {
		position: relative;
		flex: 1;
		min-height: 0;
		margin: var(--space-2);
		/* The board handles its own taps; no double-tap zoom delay. */
		touch-action: manipulation;
	}
	/* Room under the board for the docked reminder bank, and the walk-through strip. */
	.board {
		margin-bottom: calc(var(--tray-h) + 2 * var(--space-2));
	}
	.board.walking {
		margin-bottom: calc(var(--strip-h) + var(--tray-h) + 3 * var(--space-2));
	}
	/* Each tab scrolls on its own (Trevor). */
	.grimoire.fill {
		height: 100%;
		min-height: 0;
	}
	/* A point on the board with its seat centred on it. */
	/* While arranging, a press drags a seat instead of scrolling or zooming. */
	.arranging {
		touch-action: none;
		outline: 1px dashed var(--border);
		outline-offset: var(--space-1);
		border-radius: var(--radius-md);
	}
	/* Everything but a held seat and its reminders darkens (Trevor, 2026-10-26; BoardSeats). */
	.holding :global(.chip-slot:not(.on-held-seat)) {
		opacity: 0.35;
		transition: opacity var(--duration-fast);
	}
	.tap-probe {
		position: absolute;
		visibility: hidden;
		height: var(--tap-target);
		pointer-events: none;
	}
	.board-timer {
		position: absolute;
		top: var(--space-1);
		right: var(--space-1);
		z-index: var(--z-above-2);
		display: flex;
	}
	/* The timer and, once the game ends, Game over in one cell, right-aligned: the cell is as
	   wide as the wider, so the timer's hidden room holds Game over without covering Share. */
	.toolbar-timer {
		display: inline-grid;
		flex: none;
		justify-items: end;
		align-items: center;
	}
	.timer-slot,
	.game-over-slot {
		grid-area: 1 / 1;
		display: flex;
	}
	/* Shown to a player: the seats and bluffs only (ShownBluffs), the rest's room kept so nothing moves. */
	.board.showing :global(:is([data-tray], [data-testid='night-strip'])),
	.board.showing .board-timer,
	.timer-slot.gone {
		visibility: hidden;
	}
	/* Small, in the board's top left corner, clear of the seats' ring. */
	.rules-edge {
		display: flex;
		align-items: flex-start;
		gap: var(--space-1);
		position: absolute;
		top: var(--space-1);
		left: var(--space-1);
		z-index: var(--z-above-2);
	}
</style>
