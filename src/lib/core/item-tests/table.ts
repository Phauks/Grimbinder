/**
 * The table a game's tests play on (`format.ts`): seats named Ana, Ben, Cat, ... in seating
 * order, one per character cast, on a deterministic engine, so the same test gives the same
 * answer on every device and in CI. Pure: the characters come from whoever runs the tests (the
 * app's loaded data in the Game designer, the committed data in Vitest).
 */
import type {
	Alignment,
	Character,
	CharacterId,
	ReminderLabel,
	Script
} from '#lib/core/data/index.ts';
import {
	createGame,
	dispatch,
	pickHistory,
	type Command,
	type EngineContext,
	type EngineWarning,
	type GameSession
} from '#lib/core/engine/index.ts';
import { scriptCharacterIds, type CharacterLookup } from '#lib/core/model/characters.ts';
import type { PastPicks } from '#lib/core/model/picks.ts';
import type { DeathCause, Game, SeatId } from '#lib/core/model/types.ts';

/** The players' names, in seating order. */
export const SEAT_NAMES = [
	'Ana',
	'Ben',
	'Cat',
	'Dev',
	'Eve',
	'Fay',
	'Gus',
	'Hal',
	'Ivy',
	'Jo',
	'Kit',
	'Lu',
	'Mo',
	'Ned',
	'Oz',
	'Pip',
	'Quin',
	'Roz',
	'Sam',
	'Tia'
] as const;

/**
 * A deterministic context: ids `id-1`, `id-2`, ...; a clock that ticks 1000 ms per call from
 * 2026-10-15; and a seeded random sequence (or a fixed list, repeated).
 */
export function steadyContext(options: {
	characters: CharacterLookup;
	random?: number[];
	seed?: number;
}): EngineContext {
	let id = 0;
	let time = Date.UTC(2026, 9, 15);
	let seed = options.seed ?? 42;
	let next = 0;
	return {
		characters: options.characters,
		newId: () => `id-${++id}`,
		now: () => (time += 1000),
		random: () => {
			if (options.random) return options.random[next++ % options.random.length];
			// Park-Miller LCG.
			seed = (seed * 48271) % 2147483647;
			return (seed - 1) / 2147483646;
		}
	};
}

/** Runs commands in order and throws if any is refused, naming it. */
export function runCommands(
	session: GameSession,
	ctx: EngineContext,
	...commands: Command[]
): GameSession & { warnings: EngineWarning[] } {
	let current = session;
	let warnings: EngineWarning[] = [];
	for (const command of commands) {
		const result = dispatch(current, command, ctx);
		if (!result.ok) throw new Error(`${command.type} refused: ${result.error.message}`);
		current = result.session;
		warnings = result.warnings;
	}
	return { ...current, warnings };
}

/** A new game of `count` seats on `script`, named in seating order when `named`. */
export function seatTable(
	script: Script,
	count: number,
	ctx: EngineContext,
	named = true
): { session: GameSession; seats: SeatId[] } {
	const created = createGame({ type: 'CreateGame', script, playerCount: count }, ctx);
	if (!created.ok) throw new Error(created.error.message);
	const seats = [...created.session.game.seating];
	if (count > SEAT_NAMES.length) throw new Error(`at most ${SEAT_NAMES.length} seats`);
	const session = named
		? runCommands(
				created.session,
				ctx,
				...seats.map((seatId, i): Command => ({
					type: 'RenameSeat',
					seatId,
					playerName: SEAT_NAMES[i]
				}))
			)
		: created.session;
	return { session, seats };
}

/** One named seat per character in `cast`, in seating order, each given its character. */
export function seatCast(
	cast: readonly CharacterId[],
	script: Script,
	ctx: EngineContext
): { session: GameSession & { warnings: EngineWarning[] }; seats: SeatId[] } {
	const { session, seats } = seatTable(script, cast.length, ctx);
	const done = runCommands(
		session,
		ctx,
		...cast.map((characterId, i): Command => ({
			type: 'AssignCharacter',
			seatId: seats[i],
			characterId
		}))
	);
	return { session: done, seats };
}

/** A seat by its place in the cast (0 is the first) or by the character first cast there. */
export type SeatRef = number | CharacterId;

/** A game set up for one example, and the steps that move it on. */
export class Scenario {
	constructor(
		readonly session: GameSession,
		readonly ctx: EngineContext,
		/** Seat ids in seating order, one per cast character. */
		readonly seats: readonly SeatId[],
		private readonly cast: readonly CharacterId[]
	) {}

	/** The game as it stands. */
	get game(): Game {
		return this.session.game;
	}

	/** The characters the game knows: the test script's, official ones and any custom. */
	get characters(): CharacterLookup {
		return this.ctx.characters;
	}

	/** The seat id of a place in the cast, or of the seat a character was cast in. */
	seat(ref: SeatRef): SeatId {
		const index = typeof ref === 'number' ? ref : this.cast.indexOf(ref);
		const seatId = this.seats[index];
		if (seatId === undefined) throw new Error(`no seat ${String(ref)} in this scenario`);
		return seatId;
	}

	/** Runs engine commands; each may be a function of the scenario, to read the game. */
	do(...commands: (Command | ((s: Scenario) => Command))[]): Scenario {
		return commands.reduce<Scenario>((at, command) => {
			const resolved = typeof command === 'function' ? command(at) : command;
			return new Scenario(runCommands(at.session, at.ctx, resolved), at.ctx, at.seats, at.cast);
		}, this);
	}

	/** Puts `characterId`'s `label` reminder on a seat. */
	reminder(on: SeatRef, characterId: CharacterId, label: ReminderLabel): Scenario {
		return this.do({
			type: 'AddReminder',
			seatId: this.seat(on),
			reminder: { characterId, label }
		});
	}

	/** Moves `characterId`'s latest-placed `label` reminder to a seat. */
	moves(characterId: CharacterId, label: ReminderLabel, to: SeatRef): Scenario {
		const token = this.game.seating
			.flatMap((id) => this.game.seats[id].reminders)
			.findLast((r) => r.characterId === characterId && r.label === label);
		if (!token) throw new Error(`no ${characterId} ${label} reminder to move`);
		return this.do({ type: 'MoveReminder', reminderId: token.reminderId, toSeatId: this.seat(to) });
	}

	/** Each reminder's picks before tonight. */
	pastPicks(): PastPicks {
		return pickHistory(this.session.log);
	}

	/** Every character here, the script's own before the ones that only come with the app. */
	private scriptFirst(): Character[] {
		const own = new Set(scriptCharacterIds(this.game.script));
		const all = [...this.characters.values()];
		return [...all.filter((c) => own.has(c.id)), ...all.filter((c) => !own.has(c.id))];
	}

	/** A Poisoned reminder on a seat, from the game's character that places one until dusk. */
	poisoned(on: SeatRef): Scenario {
		const poisons = this.scriptFirst().find((c) => c.rules?.reminderEnds?.Poisoned === 'dusk');
		if (!poisons) throw new Error('no character here places a Poisoned reminder until dusk');
		return this.reminder(on, poisons.id, 'Poisoned');
	}

	/**
	 * The reminder that a seat's player only thinks they are the character cast, from the game's
	 * character that is drunk all game (the Drunk's Is The Drunk).
	 */
	drunk(on: SeatRef): Scenario {
		const isDrunk = this.scriptFirst().find(
			({ rules }) => rules?.impairs?.self?.reason === 'drunk'
		);
		const label = isDrunk && [...isDrunk.reminders, ...isDrunk.remindersGlobal][0];
		if (!label) throw new Error('no character here is drunk all game');
		return this.reminder(on, isDrunk.id, label);
	}

	/** Marks a seat dead, by `cause` when given (a death cause or the character that killed). */
	dies(on: SeatRef, cause?: DeathCause): Scenario {
		return this.do({
			type: 'SetDead',
			seatId: this.seat(on),
			dead: true,
			...(cause === undefined ? {} : { cause })
		});
	}

	/** Changes a seat's character, and its alignment when given. */
	becomes(on: SeatRef, characterId: CharacterId, alignment?: Alignment): Scenario {
		return this.do({
			type: 'AssignCharacter',
			seatId: this.seat(on),
			characterId,
			...(alignment ? { alignment } : {})
		});
	}

	/** Puts a Fabled or Loric in play. */
	rule(characterId: CharacterId): Scenario {
		return this.do({ type: 'AddRuleCharacter', characterId });
	}

	/** Logs a nomination. */
	nominate(by: SeatRef, nominee: SeatRef): Scenario {
		return this.do({ type: 'Nominate', nominator: this.seat(by), nominee: this.seat(nominee) });
	}

	/** Records whom the latest nominee chose (the Big Wig's speaker). */
	nomineeChose(chosen: SeatRef): Scenario {
		const latest = this.game.today.entries.findLast((e) => e.kind === 'nomination');
		if (!latest) throw new Error('nomineeChose needs a nomination first');
		return this.do({
			type: 'ChooseForNomination',
			entryId: latest.entryId,
			chosen: this.seat(chosen)
		});
	}

	/** Executes a seat. */
	execute(on: SeatRef): Scenario {
		return this.do({ type: 'Execute', seatId: this.seat(on) });
	}

	/** Starts a new day (Dawn): today's log moves to the past days. */
	newDay(): Scenario {
		return this.do({ type: 'NewDay' });
	}

	/** Ends the day (Dusk): the night begins. */
	dusk(): Scenario {
		return this.do({ type: 'Dusk' });
	}
}

/** A scenario on `script`: one named seat per character in `cast`, in seating order. */
export function castScenario(
	cast: readonly CharacterId[],
	script: Script,
	characters: CharacterLookup
): Scenario {
	const ctx = steadyContext({ characters });
	const { session, seats } = seatCast(cast, script, ctx);
	return new Scenario(session, ctx, seats, cast);
}
