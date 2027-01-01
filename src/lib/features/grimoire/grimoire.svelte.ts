import type { PublicLook } from '#lib/core/sync/public-projection.ts';
import type { WatchedTable } from '#lib/core/sync/watched-table.ts';
import { dawnGames, pickHistory, type Command } from '#lib/core/engine/index.ts';
import {
	becomesOffer,
	type BecomesOffer,
	followedAlignmentOffer,
	inheritedCharacterOffer
} from '#lib/core/rules/abilities/becomes.ts';
import { reincarnatedBy } from '#lib/core/rules/abilities/reincarnation.ts';
import { survivesFirstDeath, deathReminder } from '#lib/core/rules/abilities/first-death.ts';
import { linkedDeaths, type LinkedDeaths } from '#lib/core/rules/abilities/linked-death.ts';
import { explosionOf, type Explosion } from '#lib/core/rules/day/explosion.ts';
import { remindersRunOutByDawn } from '#lib/core/rules/reminders/reminder-ends.ts';
import { counterMoves } from '#lib/core/rules/reminders/counters.ts';
import { tonight as tonightOf } from '#lib/core/rules/night/board-steps.ts';
import { type Night } from '#lib/core/model/overrides.ts';
import { doneKey } from '#lib/features/grimoire/night/night-steps.ts';
import {
	alignmentOf,
	reminderHolder,
	replacedBy,
	scriptCharacterIds,
	type SeatId
} from '#lib/core/model/index.ts';
import type { Alignment, CharacterId, ReminderLabel } from '#lib/core/data/index.ts';
import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import { outsideTheBag } from '#lib/core/data/ruleset/ports.ts';
import { keepIconsOffline } from '#lib/features/offline/keep-offline.ts';
import type { OpenGame } from '#lib/features/game/session.svelte.ts';
import type { CounterTime } from '#lib/core/data/parts/counter.ts';
import { toast } from '#lib/ui/primitives/toaster.ts';
import { preferences } from '#lib/ui/preferences.svelte.ts';
import { reminderFitWarning, warningText } from './board.ts';
import { reminderKey } from '#lib/features/board/reminders.ts';
import { EMPTY_ROOM_MAP, type RoomMap } from '#lib/ui/seating/room-map.ts';
import type { Room } from '#lib/ui/seating/rooms.ts';
import {
	DEFAULT_SEAT_LAYOUT,
	movedInto,
	type SeatLayout,
	type SeatPoint
} from '#lib/ui/seating/seat-layout.ts';
import { newRoomName, roomName } from '#lib/features/room-map/room-labels.ts';
import type { Game, Reminder, ReminderId } from '#lib/core/model/index.ts';
import {
	bankCopies,
	forgetPastNames,
	forgetUpsideDownMarks,
	reminderCopyIds,
	reminderSpots,
	rooms,
	seatLayouts
} from '#lib/features/board/device-notes.ts';
import {
	nightUnderway,
	nightViews,
	stageStarts,
	type StageStarts,
	type NightView
} from '#lib/features/board/game-progress.ts';
import { isSideGame } from '#lib/features/game/side-games.ts';

/**
 * The grimoire board's controller: runs commands on the open game and shows warnings and
 * refusals as toasts (overlays, so the board never moves), plus the device-only seat
 * layout.
 */
/**
 * Dawn's and dusk's automatic reminder changes, behind one Storyteller setting, Remove
 * reminders that run out (Trevor, 2026-11-03): Off keeps them all, Ask at dawn to remove keeps
 * them until the dawn's Reset Reminders dialog, Automatically remove takes them off on time.
 */
function keepReminders(): { keepReminders?: true } {
	return preferences.current.reminderRemoval === 'auto' ? {} : { keepReminders: true };
}

/** The table as a room's phones have it, and how the game ended, sent with a grimoire. */
export class Grimoire {
	layout = $state.raw<SeatLayout>(DEFAULT_SEAT_LAYOUT);
	/** Someone else's board: the background its Storyteller shared (Grim view). */
	look = $state.raw<PublicLook>();
	/** And the room it came through, which holds that background's picture. */
	room = $state.raw<string>();
	/** Someone else's board: its shape (width ÷ height), whose places round the ring it keeps. */
	aspect = $state.raw<number>();
	/** Someone else's board: its seated players' own pictures by seat, from `room`. */
	pictures = $state.raw<Partial<Record<SeatId, string>>>();
	/** Someone else's board: when its device saw the game and each night begin. */
	sentStarts = $state.raw<StageStarts>();
	/** Someone else's board: the table and its end as that room's phones have them. */
	watched = $state.raw<WatchedTable>();

	constructor(readonly open: OpenGame) {
		forgetUpsideDownMarks();
		forgetPastNames();
		this.layout = seatLayouts.read(open.game.gameId);
		this.reminderSpots = reminderSpots.read(open.game.gameId);
		this.copies = reminderCopyIds.read(open.game.gameId);
		this.bankCopies = bankCopies.read(open.game.gameId);
		this.nightView = nightViews.read(open.game.gameId);
		this.nightDone = this.nightView.done;
		this.nightDay = this.nightView.day ?? open.game.pastDays.length;
		// Icons are stored only once shown; store the ones this game may need mid-game, so
		// the Traveller and Fabled pickers and an older game's script work offline.
		const onScript = scriptCharacterIds(open.game.script);
		const ruleset = rulesetOf(open.game.script);
		keepIconsOffline(
			[...open.characters.values()].filter(
				(c) => outsideTheBag(ruleset, c.type) || onScript.includes(c.id)
			)
		);
	}

	/**
	 * Night steps the Storyteller ticked off (`<night>:<step id>`), kept on this device with
	 * the night order view (`nightViews`); the night order never ticks anything by itself.
	 */
	nightDone = $state.raw<readonly string[]>([]);
	/** The night as it was saved on this device, for the board to reopen after a reload. */
	readonly nightView: NightView;

	/**
	 * The night being run, by the number of days before it. It is kept while the night order
	 * is open, so ticking Dawn (which starts a new day) doesn't clear the night's ticks.
	 */
	nightDay = $state(0);

	/** Saves which night order view is open, with the ticks. */
	saveNightView(view: Omit<NightView, 'done' | 'day'>): void {
		nightViews.write(this.game.gameId, {
			...view,
			day: this.nightDay,
			done: [...this.nightDone]
		});
	}

	/** Opening the night order runs tonight's night. */
	beginNight(): void {
		this.nightDay = this.game.pastDays.length;
	}

	isNightStepDone(night: Night, step: { id: string }): boolean {
		return this.nightDone.includes(doneKey(this.nightDay, night, step));
	}

	/**
	 * Ticks or unticks a night step. Ticking Dawn ends the night and starts a new day
	 * (Trevor, 2026-10-16), once a night; History's Restore undoes it. The board's
	 * walk-through ticks Dawn without it (`startDay: false`): its End night starts the day.
	 */
	toggleNightStep(night: Night, step: { id: string }, { startDay = true } = {}): void {
		if (this.open.viewOnly) {
			toast('Not done', this.open.readOnlyMessage);
			return;
		}
		const key = doneKey(this.nightDay, night, step);
		const ticking = !this.nightDone.includes(key);
		this.nightDone = ticking ? [...this.nightDone, key] : this.nightDone.filter((k) => k !== key);
		nightViews.write(this.game.gameId, {
			...nightViews.read(this.game.gameId),
			day: this.nightDay,
			done: [...this.nightDone]
		});
		const tonight = ticking && this.nightDay === this.game.pastDays.length;
		// Dusk takes off the reminders that last until dusk (the Poisoner's Poisoned).
		if (tonight && step.id === 'dusk' && this.run({ type: 'Dusk', ...keepReminders() }))
			this.moveCounters('dusk');
		if (startDay && tonight && step.id === 'dawn') this.beginDay();
	}

	/**
	 * The reminders that ran out by this dawn, waiting on the Reset Reminders dialog
	 * (Settings, Remove reminders that run out: Ask at dawn to remove). Empty when nothing asks.
	 */
	dawnAsk = $state.raw<readonly ReminderId[]>([]);
	#afterDawnAsk: (() => void) | undefined;

	/**
	 * The dawn or dusk whose counting reminders wait on the Move counting reminders dialog
	 * (Settings, Move counting reminders: Ask, plan M53); none when nothing asks. At dawn it
	 * follows the Reset Reminders dialog (`#countersAfterReset`).
	 */
	counterAsk = $state.raw<CounterTime | undefined>(undefined);
	#countersAfterReset = false;

	/** Runs `next` once dawn's dialogs are answered, or now when none is open. */
	afterDawnAsk(next: () => void): void {
		if (this.dawnAsk.length === 0 && this.counterAsk === undefined) next();
		else this.#afterDawnAsk = next;
	}

	/** The Reset Reminders dialog is answered (Confirm, Cancel or closed). */
	dawnAnswered(): void {
		this.dawnAsk = [];
		if (this.#countersAfterReset) {
			this.#countersAfterReset = false;
			this.counterAsk = 'dawn';
			return;
		}
		this.#dawnAsksDone();
	}

	/** The Move counting reminders dialog is answered: Confirm (`move`), or Cancel or closed. */
	countersAnswered(move: boolean): void {
		const at = this.counterAsk;
		this.counterAsk = undefined;
		if (move && at !== undefined) this.run({ type: 'AdvanceCounters', at });
		if (at === 'dawn') this.#dawnAsksDone();
	}

	#dawnAsksDone(): void {
		const next = this.#afterDawnAsk;
		this.#afterDawnAsk = undefined;
		next?.();
	}

	/**
	 * Moves the counting reminders at a new day or night (plan M53, Trevor 2026-11-04) as the
	 * Storyteller's setting says: Off leaves them, Ask opens the dialog, Automatically moves them.
	 */
	private moveCounters(at: CounterTime): void {
		const mode = preferences.current.countingReminders;
		const moves = counterMoves(this.game, this.open.characters, at);
		// Off still counts up the number tokens the Storyteller set to count up, one by one.
		if (mode === 'off') {
			if (moves.some((m) => m.kind === 'number'))
				this.run({ type: 'AdvanceCounters', at, numbersOnly: true });
			return;
		}
		if (moves.length === 0) return;
		if (mode === 'auto') this.run({ type: 'AdvanceCounters', at });
		else if (at === 'dawn' && this.dawnAsk.length > 0) this.#countersAfterReset = true;
		else this.counterAsk = at;
	}

	/** Starts a new day, taking reminders that ran out off as the Storyteller's setting says. */
	private beginDay(): boolean {
		if (preferences.current.reminderRemoval !== 'ask') {
			if (!this.run({ type: 'NewDay', ...keepReminders() })) return false;
			this.moveCounters('dawn');
			return true;
		}
		const ranOut = remindersRunOutByDawn(this.game, this.open.characters);
		if (!this.run({ type: 'NewDay', askReminders: true })) return false;
		// Those the dawn itself took off (the Flowergirl's swap) are not asked about.
		this.dawnAsk = ranOut.filter((id) => reminderHolder(this.game, id) !== undefined);
		this.moveCounters('dawn');
		return true;
	}

	/**
	 * Tonight's night is running: Dusk is ticked (Run night's walk-through or the day's End
	 * day) and no new day has started since.
	 */
	get nightRunning(): boolean {
		const night = tonightOf(this.game);
		return (
			this.nightDay === this.game.pastDays.length && this.isNightStepDone(night, { id: 'dusk' })
		);
	}

	/**
	 * Tonight's night has begun: a step of it is ticked and no new day has started since.
	 * The bank's button then picks the walk-through up again (Run night) rather than offering
	 * Start game or End day.
	 */
	get nightUnderway(): boolean {
		return nightUnderway({ day: this.nightDay, done: this.nightDone }, this.game.pastDays.length);
	}

	/**
	 * Starts Day 1 at Start game, in a game whose rounds open with a day (`opensWithDay`):
	 * there is no night before it.
	 */
	startFirstDay(): boolean {
		if (this.open.viewOnly) {
			toast('Not done', this.open.readOnlyMessage);
			return false;
		}
		if (this.game.pastDays.length !== 0) return false;
		return this.beginDay();
	}

	/**
	 * Ends this round and starts the next, in a game with no nights (`playsNights`): what lasts
	 * until dusk runs out, then what lasts until dawn, as over a night.
	 */
	nextRound(): boolean {
		if (this.open.viewOnly) {
			toast('Not done', this.open.readOnlyMessage);
			return false;
		}
		if (this.game.pastDays.length === 0) return false;
		if (this.run({ type: 'Dusk', ...keepReminders() })) this.moveCounters('dusk');
		return this.beginDay();
	}

	/**
	 * Ends tonight's night and starts a new day, from the board's End night button (Trevor,
	 * 2026-10-18; it replaces ticking Dawn). Once a night; History's Restore undoes it.
	 */
	endNight(): boolean {
		if (this.open.viewOnly) {
			toast('Not done', this.open.readOnlyMessage);
			return false;
		}
		if (this.nightDay !== this.game.pastDays.length) return false;
		return this.beginDay();
	}

	/** Goes up as this game's ending changes, which the board then reads again (`endedGames`). */
	endings = $state(0);

	/** When the game and each night began, for History's stages: as sent, or as kept here. */
	get starts(): StageStarts {
		return this.sentStarts ?? stageStarts.read(this.game.gameId);
	}

	/** Where reminders were dropped, for reminders that stay where they are dropped. */
	reminderSpots = $state.raw<Readonly<Record<string, SeatPoint>>>({});
	/**
	 * Reminders made with Duplicate reminder (device-only, `reminderCopyIds`). Replaced, never
	 * changed in place, so a plain Set is enough.
	 */
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	copies = $state.raw<ReadonlySet<ReminderId>>(new Set());

	/** Marks a reminder as a duplicate, a token beyond the game's own. */
	markCopy(reminderId: ReminderId): void {
		// eslint-disable-next-line svelte/prefer-svelte-reactivity
		this.copies = new Set([...this.copies, reminderId]);
		reminderCopyIds.write(this.game.gameId, this.copies);
	}

	/**
	 * Copies added to the reminder bank by key (device-only, `bankCopies`): a Duplicate
	 * reminder lands in the bank (Trevor, 2026-10-20). Replaced, never changed in place.
	 */
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	bankCopies = $state.raw<ReadonlyMap<string, number>>(new Map());

	/** Adds one more copy of a reminder to the bank. */
	addBankCopy(reminder: Reminder): void {
		const key = reminderKey(reminder);
		// eslint-disable-next-line svelte/prefer-svelte-reactivity
		const next = new Map(this.bankCopies);
		next.set(key, (next.get(key) ?? 0) + 1);
		this.bankCopies = next;
		bankCopies.write(this.game.gameId, next);
	}

	/** Copies of a reminder Duplicate added to the bank, still there. */
	bankCopyCount(reminder: Reminder): number {
		return this.bankCopies.get(reminderKey(reminder)) ?? 0;
	}

	/** Takes one Duplicate copy back out of the bank (Trevor, 2026-10-24). */
	removeBankCopy(reminder: Reminder): void {
		const key = reminderKey(reminder);
		const n = this.bankCopies.get(key) ?? 0;
		if (n <= 0) return;
		// eslint-disable-next-line svelte/prefer-svelte-reactivity
		const next = new Map(this.bankCopies);
		if (n === 1) next.delete(key);
		else next.set(key, n - 1);
		this.bankCopies = next;
		bankCopies.write(this.game.gameId, next);
	}

	/**
	 * Changes where seats are drawn on this device; the seating order is untouched. `keep`: a
	 * changed room map is kept in the room, or for this game only (room-moves.svelte.ts).
	 */
	setLayout(layout: SeatLayout, keep: 'room' | 'game' = 'room'): void {
		if (layout.map !== this.layout.map) {
			// A map drawn for another number of players already says which (room-counts.ts).
			const { template, seats = this.game.seating.length } = layout.map;
			if (!template && !layout.map.seats) layout = { ...layout, map: { ...layout.map, seats } };
			// The room map outlasts the game: a change to it is kept in the room the game started
			// in, or a game with none gets a new room once its map has anything on it.
			if (keep === 'room') this.#keepMap(layout.map);
		}
		this.layout = layout;
		seatLayouts.write(this.game.gameId, layout);
	}

	#keepMap(map: RoomMap): void {
		const { gameId, seating } = this.game;
		if (isSideGame(gameId)) return;
		rooms.keepFromGame(gameId, map, seating.length, () => newRoomName(rooms.read()));
	}

	/** Keeps the room as it is on the board now, moves made for this game included: its name. */
	keepRoom(): string | undefined {
		this.#keepMap(this.layout.map);
		const room = rooms.ofGame(this.game.gameId);
		return room && roomName(room);
	}

	/**
	 * Plays on in `room`, or in none: the board takes its map, and seats with a spot there go to
	 * it. The room itself is not changed.
	 */
	useRoom(room: Room | undefined): void {
		const { gameId, seating } = this.game;
		if (room) rooms.setGame(gameId, room.id);
		else rooms.forgetGame(gameId);
		this.layout = movedInto(this.layout, room?.map ?? EMPTY_ROOM_MAP, seating);
		seatLayouts.write(gameId, this.layout);
	}

	/** Two players swap places (SeatArranging's `SeatTable`), one History entry. */
	swap(seatA: SeatId, seatB: SeatId): boolean {
		return this.run({ type: 'SwapSeats', seatA, seatB });
	}

	/** A seat moves to `position` in the seating order (SeatArranging's `SeatTable`). */
	move(seatId: SeatId, position: number): void {
		this.run({ type: 'MoveSeat', seatId, position });
	}

	get game() {
		return this.open.game;
	}

	/**
	 * The game as it stood at the latest "New day", for countdown tokens that move on each
	 * night; undefined before the first day.
	 */
	readonly atDawn = $derived.by(() => dawnGames(this.open.session.log).at(-1));

	/**
	 * Each reminder token's picks before tonight, in the order made (M90), so a token whose
	 * pick must differ from earlier ones is not suggested on them.
	 */
	readonly pastPicks = $derived.by(() => pickHistory(this.open.session.log));

	/**
	 * Whether it is day on this device: a day has begun and tonight's night has not (a death
	 * marked now is a daytime death, for the Godfather's and Zombuul's Died Today).
	 */
	get isDay(): boolean {
		return this.game.pastDays.length > 0 && !this.nightRunning && !this.nightUnderway;
	}

	/** Runs a command; returns whether it was accepted. */
	run(given: Command): boolean {
		const command: Command =
			given.type === 'SetDead' && given.dead && this.isDay ? { ...given, day: true } : given;
		const misfit = this.misfit(command);
		const before = this.open.game;
		const result = this.open.run(command);
		if (!result.ok) {
			toast('Not done', result.error.message);
			return false;
		}
		for (const warning of result.warnings) {
			const text = warningText(warning);
			if (text) toast('Note', text);
		}
		const becomes = this.askBecomes(command, before);
		// The Snake Charmer's Poisoned goes on the Demon it chose, who is about to swap.
		if (misfit && becomes !== 'swap') toast('Note', misfit);
		this.askAlignment(command);
		this.askFirstDeath(command);
		if (command.type === 'Execute') {
			const explosion = explosionOf(before, command.seatId, this.open.characters);
			if (explosion) this.explosionAsk = { ...explosion, seatId: command.seatId };
		}
		return true;
	}

	/**
	 * An executed player whose character explodes, its ability working before the execution
	 * (the Boomdandy, `explosionOf`): the board asks who lives, then who was pointed at most.
	 */
	explosionAsk = $state.raw<(Explosion & { seatId: SeatId }) | undefined>();

	/** The seat and reminder an AddReminder or MoveReminder just put down. */
	private placed(command: Command): { seatId: SeatId; reminder: Reminder } | undefined {
		if (command.type !== 'AddReminder' && command.type !== 'MoveReminder') return undefined;
		const seatId = command.type === 'AddReminder' ? command.seatId : command.toSeatId;
		const reminder = this.open.game.seats[seatId]?.reminders.find((r) =>
			command.type === 'AddReminder'
				? r.characterId === command.reminder.characterId && r.label === command.reminder.label
				: r.reminderId === command.reminderId
		);
		return reminder ? { seatId, reminder } : undefined;
	}

	/**
	 * A seat whose reminder says it became the Demon (the Scarlet Woman's "Is The Demon"):
	 * the board offers to change its character to that Demon (Trevor, 2026-10-19), `demon`. Or a
	 * seat whose marked player died, which takes over their character (the Doppelganger).
	 */
	characterAsk = $state.raw<
		{ seatId: SeatId; characterId: CharacterId; alignment: Alignment; demon: boolean } | undefined
	>();

	/**
	 * A player just marked dead whose ability stops their first death, unused and working (the
	 * Fool, not by the Assassin): the board offers to keep them alive and spend the ability
	 * (`survivesFirstDeath`; Trevor, 2026-10-22). With `places`, the death sets off the ability
	 * instead and the board offers to place its reminder, the player staying dead (the Barber's
	 * "Haircuts Tonight", `deathReminder`; Trevor, 2026-11-06). With `chosen`, it goes on a player
	 * the Storyteller picks (the Sweetheart's Drunk; Trevor, 2026-11-10).
	 */
	firstDeathAsk = $state.raw<
		| {
				seatId: SeatId;
				characterId: CharacterId;
				token: ReminderLabel;
				places?: true;
				chosen?: true;
		  }
		| undefined
	>();

	private askFirstDeath(command: Command): void {
		const death =
			command.type === 'SetDead' && command.dead
				? { seatId: command.seatId, cause: command.cause }
				: command.type === 'Execute'
					? { seatId: command.seatId, cause: 'execution' as const }
					: undefined;
		if (!death || !this.open.game.seats[death.seatId]?.dead) return;
		const saver = survivesFirstDeath(
			this.open.game,
			death.seatId,
			death.cause,
			this.open.characters
		);
		if (saver) {
			this.firstDeathAsk = {
				seatId: death.seatId,
				characterId: saver.source.characterId,
				token: saver.spentToken
			};
			return;
		}
		const placed = deathReminder(this.open.game, death.seatId, death.cause, this.open.characters);
		if (placed) {
			this.firstDeathAsk = {
				seatId: death.seatId,
				characterId: placed.characterId,
				token: placed.label,
				places: true,
				...(placed.chosen ? { chosen: true as const } : {})
			};
			return;
		}
		const via = reincarnatedBy(this.open.game, death.seatId, this.open.characters);
		if (via) {
			this.reincarnateAsk = { seatId: death.seatId, via };
			return;
		}
		const linked = linkedDeaths(this.open.game, death.seatId, this.open.characters);
		if (linked) this.linkedDeathAsk = { seatId: death.seatId, ...linked };
	}

	/**
	 * A player just marked dead who takes others with them (Cupid's Lovers, `linkedDeaths`): the
	 * board offers to mark the other players carrying that reminder dead too.
	 */
	linkedDeathAsk = $state.raw<({ seatId: SeatId } & LinkedDeaths) | undefined>();

	/**
	 * A player just marked dead who is reborn as a Traveller the Storyteller picks (the Hindu's
	 * first four deaths, `reincarnatedBy`): the board offers the Travellers.
	 */
	reincarnateAsk = $state.raw<{ seatId: SeatId; via: CharacterId } | undefined>();

	/**
	 * Two seats to swap characters and alignments (the Snake Charmer's Poisoned put on the
	 * Demon it chose): the board offers the swap.
	 */
	swapAsk = $state.raw<{ seatId: SeatId; withSeatId: SeatId } | undefined>();

	/**
	 * A reminder that says its player changed character or alignment, just placed or taken off
	 * (`becomesOffer`): the board offers that change. Returns which change it offered.
	 */
	private askBecomes(command: Command, before: Game): BecomesOffer['into'] | undefined {
		const characters = this.open.characters;
		const game = this.open.game;
		const placed = this.placed(command);
		let offer = placed && becomesOffer(game, placed.seatId, placed.reminder, characters);
		if (!offer && command.type === 'RemoveReminder') {
			const seatId = before.seating.find((id) =>
				before.seats[id].reminders.some((r) => r.reminderId === command.reminderId)
			);
			const reminder = seatId
				? before.seats[seatId].reminders.find((r) => r.reminderId === command.reminderId)
				: undefined;
			if (seatId && reminder) offer = becomesOffer(game, seatId, reminder, characters, 'removed');
		}
		// A player whose alignment just changed carries a token whose character follows it (the
		// Ogre's Friend, with its optional rule).
		if (!offer && command.type === 'SetAlignment')
			offer = followedAlignmentOffer(game, command.seatId, characters);
		// A player who just died carries the token of one who takes over their character
		// (Ultimate Werewolf's Doppelganger).
		if (!offer && (command.type === 'SetDead' || command.type === 'Execute'))
			offer = inheritedCharacterOffer(game, command.seatId, characters);
		if (!offer) return undefined;
		if (offer.into === 'swap')
			this.swapAsk = { seatId: offer.seatId, withSeatId: offer.withSeatId };
		else if (offer.into === 'evil')
			this.alignmentAsk = {
				seatId: offer.seatId,
				characterId: offer.characterId,
				alignment: 'evil'
			};
		else if (offer.into === 'alignment')
			this.alignmentAsk = {
				seatId: offer.seatId,
				characterId: offer.characterId,
				alignment: offer.alignment
			};
		else
			this.characterAsk = {
				seatId: offer.seatId,
				characterId: offer.characterId,
				alignment: offer.into === 'character' ? offer.alignment : 'evil',
				demon: offer.into === 'demon'
			};
		return offer.into;
	}

	/**
	 * A seat the Storyteller just marked as truly an evil character (Marionette, Trevor
	 * 2026-10-17) whose alignment isn't evil yet: the board asks whether to make it evil.
	 */
	alignmentAsk = $state.raw<
		{ seatId: SeatId; characterId: CharacterId; alignment: Alignment } | undefined
	>();

	private askAlignment(command: Command): void {
		const placed = this.placed(command);
		if (!placed) return;
		const game = this.open.game;
		const { seatId } = placed;
		const source = replacedBy(placed.reminder, this.open.characters);
		if (!source || (source.type !== 'minion' && source.type !== 'demon')) return;
		if (alignmentOf(game, seatId) === 'evil') return;
		this.alignmentAsk = { seatId, characterId: source.id, alignment: 'evil' };
	}

	/**
	 * Reminder target rules (Trevor, 2026-10-16): a reminder put on a seat that doesn't fit it
	 * is still placed, with a toast saying why, wherever it was placed from.
	 */
	private misfit(command: Command): string | undefined {
		const game = this.open.game;
		const characters = this.open.characters;
		if (command.type === 'AddReminder')
			return reminderFitWarning(game, command.reminder, command.seatId, characters, this.pastPicks);
		if (command.type === 'MoveReminder') {
			for (const seatId of game.seating) {
				const r = game.seats[seatId].reminders.find((x) => x.reminderId === command.reminderId);
				if (r) return reminderFitWarning(game, r, command.toSeatId, characters, this.pastPicks);
			}
		}
		return undefined;
	}

	rename(seatId: SeatId, name: string): void {
		this.run({ type: 'RenameSeat', seatId, playerName: name });
	}

	/**
	 * Adds a seat at `position` in the seating order (the end when left out); returns its id.
	 * Once the game has started the seat is not in play (Trevor, 2026-10-31: a Traveller who
	 * arrives mid-game sits down before the night they join at) until the night's "Travellers
	 * not in play" step or the Status list brings them in; any other character given to the
	 * seat puts it in play (Trevor, 2026-11-02).
	 */
	addSeat(position?: number): SeatId | undefined {
		const before = this.game.seating;
		const started = this.game.pastDays.length > 0 || this.nightUnderway;
		const command = {
			type: 'AddSeat' as const,
			...(position !== undefined ? { position } : {}),
			...(started ? { notInPlay: true as const } : {})
		};
		if (!this.run(command)) return undefined;
		return this.game.seating.find((id) => !before.includes(id));
	}

	removeSeat(seatId: SeatId): void {
		this.run({ type: 'RemoveSeat', seatId });
	}
}
