/**
 * A secret word game of places (`place.ts`) as moves a seat makes, each player on their own
 * device (Trevor, 2026-12-18: "Design for multiple options"; core/party). The room server keeps
 * the place, the roles and the clock and sends each device only its own card. The questions are
 * asked aloud, round the table or on a call; whoever asks taps who answered. An accusation stops
 * the clock and everyone but the accused says yes or no, the accuser's own counted as a yes; the
 * clock runs on when it fails. The one who doesn't know the place says so to name it, and then
 * may not take it back.
 */
import { clockView, fairVote, seatNames, typed, type ClockView } from '../one-night/table-votes.ts';
import type { Actor, PartyRules } from '../party/types.ts';
import { castCount, isOut, yesCount } from './party-clock.ts';
import { anyPlayers, isSeconds } from './party-setup.ts';
import {
	accusationVote,
	accuse,
	allSeen,
	answered,
	canAccuse,
	canAsk,
	placeCard,
	finalAccusation,
	guessPlace,
	nextPlace,
	PLACE_FORMAT,
	placePoints,
	placeProblem,
	stopToName,
	startClock,
	startPlaces,
	stopClock,
	timeUp,
	type PlaceCard,
	type PlaceGame,
	type PlaceOutcome,
	type PlacePhase,
	type PlaceSetup
} from './place.ts';
import type { PlaceRules } from './place-rules.ts';
import type { Random } from './table.ts';

export type PlaceTableSetup = Omit<PlaceSetup, 'players'>;

/** An accusation the table is voting on; `votes` holds no one's for the accused. */
export interface Accusing {
	by: number;
	seat: number;
	votes: (boolean | null)[];
}

export interface PlaceTable {
	game: PlaceGame;
	/** Which seats have looked at their card. */
	seen: boolean[];
	accusing?: Accusing;
}

export type PlaceAction =
	| { type: 'seen' }
	/** From whoever asks: this seat answered, and asks next. */
	| { type: 'answered'; seat: number }
	| { type: 'accuse'; seat: number }
	/** A yes or no to the accusation of `seat`. */
	| { type: 'vote'; seat: number; yes: boolean }
	/** Once time is up, from the seat whose turn it is: accuse no one. */
	| { type: 'pass' }
	/** From the one who doesn't know the place: stop the clock to name it. */
	| { type: 'know' }
	| { type: 'guess'; place: string }
	/** A device saw the clock run out. */
	| { type: 'time' }
	/** From the host: run or pause the clock. */
	| { type: 'clock'; run: boolean }
	/** From the host: go on without whoever the table is waiting for. */
	| { type: 'skip' }
	/** From the host: the next round, with a new place. */
	| { type: 'next' };

/** A round no device has touched yet; one phone passed round shows its game through this. */
export const freshPlaces = (game: PlaceGame): PlaceTable => ({
	game,
	seen: game.players.map((_, seat) => seat < game.round.dealt)
});

const accusing = (game: PlaceGame, by: number, seat: number): Accusing => ({
	by,
	seat,
	votes: game.players.map((_, voter) => (voter === by ? true : null))
});

/** The vote is in: most of the table but the accused ends the round, else play goes on. */
function counted({ game, seen }: PlaceTable, vote: Accusing, now: number): PlaceTable {
	const carried = yesCount(vote.votes) * 2 > game.players.length - 1;
	if (game.round.phase === 'final')
		return { seen, game: finalAccusation(game, vote.seat, carried) };
	const next = accusationVote(game, vote.by, vote.seat, carried);
	return { seen, game: carried ? next : startClock(next, now) };
}

/** On without whoever is holding the table up. */
function skipped(table: PlaceTable, now: number): PlaceTable | string {
	const { game } = table;
	if (table.accusing) return counted(table, table.accusing, now);
	switch (game.round.phase) {
		case 'deal':
			return { ...table, game: startClock(allSeen(game), now) };
		case 'ask':
			return { ...table, game: answered(game, canAsk(game)[0]) };
		case 'guess':
			return { ...table, game: guessPlace(game, '') };
		case 'final':
			return { ...table, game: finalAccusation(game, null, false) };
		default:
			return 'phase';
	}
}

export function placeAct(
	table: PlaceTable,
	by: Actor,
	action: PlaceAction,
	random: Random,
	now: number
): PlaceTable | string {
	const { game } = table;
	const { round } = game;
	const { phase } = round;
	switch (action.type) {
		case 'skip':
			return by === 'host' ? skipped(table, now) : 'host';
		case 'next':
			if (by !== 'host') return 'host';
			return phase === 'done' ? freshPlaces(nextPlace(game, random)) : 'phase';
		case 'clock':
			if (by !== 'host') return 'host';
			if (phase !== 'ask') return 'phase';
			return { ...table, game: action.run ? startClock(game, now) : stopClock(game, now) };
		case 'time':
			if (phase !== 'ask') return 'phase';
			return isOut(round.clock, now) ? { ...table, game: timeUp(game) } : 'time';
	}
	if (by === 'host') return 'seat';
	switch (action.type) {
		case 'seen': {
			if (phase !== 'deal') return 'phase';
			const seen = table.seen.with(by, true);
			return { ...table, seen, game: seen.every(Boolean) ? startClock(allSeen(game), now) : game };
		}
		case 'answered':
			if (phase !== 'ask') return 'phase';
			if (by !== round.asking) return 'turn';
			return canAsk(game).includes(action.seat)
				? { ...table, game: answered(game, action.seat) }
				: 'seat';
		case 'accuse': {
			if (table.accusing) return 'phase';
			if (!fairVote(game.players.length, by, action.seat)) return 'vote';
			const vote = accusing(game, by, action.seat);
			if (phase === 'final') return by === round.finalTurn ? { ...table, accusing: vote } : 'turn';
			if (phase !== 'ask') return 'phase';
			return canAccuse(game).includes(by)
				? { ...table, game: accuse(game, now), accusing: vote }
				: 'used';
		}
		case 'vote': {
			const current = table.accusing;
			if (!current || current.seat !== action.seat) return 'phase';
			if (by === current.seat || by === current.by) return 'seat';
			const vote = { ...current, votes: current.votes.with(by, action.yes) };
			return castCount(vote.votes) === game.players.length - 1
				? counted(table, vote, now)
				: { ...table, accusing: vote };
		}
		case 'pass':
			if (phase !== 'final' || table.accusing) return 'phase';
			return by === round.finalTurn
				? { ...table, game: finalAccusation(game, null, false) }
				: 'turn';
		case 'know':
			if (phase !== 'ask') return 'phase';
			return by === round.odd ? { ...table, game: stopToName(game, now) } : 'seat';
		case 'guess':
			if (phase !== 'guess') return 'phase';
			if (by !== round.odd) return 'seat';
			return game.rules.places.some((p) => p.name === action.place)
				? { ...table, game: guessPlace(game, action.place) }
				: 'place';
	}
}

/** What one seat may see: their card, and what they have done. */
export interface PlaceSeatView {
	seat: number;
	card: PlaceCard;
	seen: boolean;
	/** Their yes or no to the accusation on now. */
	vote?: boolean;
}

export function placeSeatView(table: PlaceTable, seat: number): PlaceSeatView {
	const vote = table.accusing?.votes[seat];
	return {
		seat,
		card: placeCard(table.game, seat),
		seen: table.seen[seat] ?? false,
		...(typeof vote === 'boolean' ? { vote } : {})
	};
}

export interface PlaceTableView {
	players: string[];
	phase: PlacePhase;
	clock: ClockView;
	/** Who has looked at their card. */
	seen: number[];
	/** During the questions: who asks, and whom they may ask. */
	asking?: number;
	mayAsk: number[];
	/** During the questions: who may still stop the clock to accuse. */
	mayAccuse: number[];
	/** Once time is up: whose turn it is to accuse. */
	finalTurn?: number;
	/** The accusation the table is voting on, and how many of `voters` have said. */
	accusing?: { by: number; seat: number; cast: number; voters: number };
	points: number[];
	/** Who doesn't know the place, once they stop the clock to name it, or the round is over. */
	odd?: number;
	/** The round's end. */
	end?: {
		outcome: PlaceOutcome;
		place: string;
		accused?: number;
		guess?: string;
		added: number[];
	};
}

export function placeTableView(
	{ game, seen, accusing: vote }: PlaceTable,
	now: number
): PlaceTableView {
	const { round } = game;
	const { phase } = round;
	const view: PlaceTableView = {
		players: game.players,
		phase,
		clock: clockView(round.clock, now)!,
		seen: seen.flatMap((on, seat) => (on ? [seat] : [])),
		mayAsk: phase === 'ask' ? canAsk(game) : [],
		mayAccuse: phase === 'ask' ? canAccuse(game) : [],
		points: game.points
	};
	if (phase === 'ask') view.asking = round.asking;
	if (phase === 'final') view.finalTurn = round.finalTurn;
	if (vote)
		view.accusing = {
			by: vote.by,
			seat: vote.seat,
			cast: castCount(vote.votes),
			voters: game.players.length - 1
		};
	if (phase === 'guess' || phase === 'done') view.odd = round.odd;
	if (phase === 'done' && round.outcome)
		view.end = {
			outcome: round.outcome,
			place: round.place,
			...(round.accused === undefined ? {} : { accused: round.accused }),
			...(round.guess ? { guess: round.guess } : {}),
			added: placePoints(game)
		};
	return view;
}

export function placeWaitingOn({ game, seen, accusing: vote }: PlaceTable): number[] {
	const { round } = game;
	if (vote)
		return vote.votes.flatMap((v, seat) => (v === null && seat !== vote.seat ? [seat] : []));
	switch (round.phase) {
		case 'deal':
			return seen.flatMap((on, seat) => (on ? [] : [seat]));
		case 'ask':
			return [round.asking];
		case 'guess':
			return [round.odd];
		case 'final':
			return round.finalTurn === undefined ? [] : [round.finalTurn];
		default:
			return [];
	}
}

export function parsePlaceAction(raw: unknown): PlaceAction | null {
	if (typeof raw !== 'object' || raw === null) return null;
	const a = raw as Record<string, unknown>;
	const seat = Number.isInteger(a.seat) ? (a.seat as number) : undefined;
	switch (a.type) {
		case 'seen':
		case 'pass':
		case 'know':
		case 'time':
		case 'skip':
		case 'next':
			return { type: a.type };
		case 'answered':
		case 'accuse':
			return seat === undefined ? null : { type: a.type, seat };
		case 'vote':
			return seat === undefined || typeof a.yes !== 'boolean'
				? null
				: { type: 'vote', seat, yes: a.yes };
		case 'clock':
			return typeof a.run === 'boolean' ? { type: 'clock', run: a.run } : null;
		case 'guess': {
			const place = typed(a.place, 60);
			return place ? { type: 'guess', place } : null;
		}
		default:
			return null;
	}
}

export function parsePlaceSetup(
	rules: PlaceRules,
	raw: unknown,
	seats: number
): PlaceTableSetup | null {
	if (typeof raw !== 'object' || raw === null) return null;
	const { seconds } = raw as Record<string, unknown>;
	if (!isSeconds(seconds)) return null;
	return placeProblem(rules, { seconds, players: anyPlayers(seats) }) ? null : { seconds };
}

export type PlaceParty = PartyRules<
	PlaceTableSetup,
	PlaceTable,
	PlaceAction,
	PlaceSeatView,
	PlaceTableView
>;

/** A secret word game of places as a party game, for the room server and the registry. */
export const placeParty = (rules: PlaceRules): PlaceParty => ({
	kind: rules.id,
	minPlayers: rules.setup.min,
	maxPlayers: rules.setup.max,
	parseSetup: (raw, seats) => parsePlaceSetup(rules, raw, seats),
	start: (setup, names, random) =>
		freshPlaces(startPlaces(rules, { ...setup, players: seatNames(names) }, random)),
	reads: (state) => (state as Partial<PlaceTable> | undefined)?.game?.format === PLACE_FORMAT,
	parseAction: parsePlaceAction,
	act: placeAct,
	seatView: (table, seat) => placeSeatView(table, seat),
	tableView: placeTableView,
	over: ({ game }) => game.round.phase === 'done',
	waitingOn: (table) => placeWaitingOn(table)
});
