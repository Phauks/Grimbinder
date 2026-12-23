/**
 * Election games as room party games: the room server runs them for a table of own devices
 * or an online room, and a shared device runs the same entry for itself. Everything that
 * reaches here from a phone is untrusted JSON, so setups and actions are read field by field.
 */
import {
	act,
	seatView,
	startGame,
	tableView,
	waitingOn,
	type Action,
	type ElectionGame,
	type SeatView,
	type TableView
} from './game.ts';
import type { PartyRules } from '#lib/core/party/types.ts';
import { electionRules, type ElectionRules } from './rules.ts';

/** A game needs nothing set beyond its seats; the game's own id is kept to check it. */
export interface ElectionSetup {
	game: string;
}

const isRecord = (raw: unknown): raw is Record<string, unknown> =>
	typeof raw === 'object' && raw !== null && !Array.isArray(raw);

const isSeat = (value: unknown): value is number =>
	typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < 32;

/** Reads a phone's action, or null when it isn't one. */
export function parseAction(raw: unknown): Action | null {
	if (!isRecord(raw)) return null;
	switch (raw.kind) {
		case 'nominate':
			return Array.isArray(raw.seats) && raw.seats.length <= 20 && raw.seats.every(isSeat)
				? { kind: 'nominate', seats: raw.seats }
				: null;
		case 'vote':
			return typeof raw.yes === 'boolean' ? { kind: 'vote', yes: raw.yes } : null;
		case 'discard':
		case 'enact':
			return isSeat(raw.index) ? { kind: raw.kind, index: raw.index } : null;
		case 'veto':
			return { kind: 'veto' };
		case 'veto-answer':
			return typeof raw.agree === 'boolean' ? { kind: 'veto-answer', agree: raw.agree } : null;
		case 'power':
			if (raw.seat === undefined) return { kind: 'power' };
			return isSeat(raw.seat) ? { kind: 'power', seat: raw.seat } : null;
		case 'play':
			return typeof raw.card === 'string' && raw.card.length <= 40
				? { kind: 'play', card: raw.card }
				: null;
		case 'name':
			return isSeat(raw.seat) ? { kind: 'name', seat: raw.seat } : null;
		default:
			return null;
	}
}

/** One election game as a party entry: everything a room or a shared device calls. */
export type ElectionParty = PartyRules<ElectionSetup, ElectionGame, Action, SeatView, TableView>;

export function electionParty(rules: ElectionRules): ElectionParty {
	return {
		kind: rules.id,
		minPlayers: rules.setup.min,
		maxPlayers: rules.setup.max,
		parseSetup(raw, seats) {
			if (raw !== undefined && !(isRecord(raw) && (raw.game ?? rules.id) === rules.id)) return null;
			if (seats < rules.setup.min || seats > rules.setup.max) return null;
			return { game: rules.id };
		},
		start: (_setup, names, random) => startGame(rules, names, random),
		parseAction,
		// No host moves: these tables have no Storyteller, only their seats.
		act: (state, by, action, random) =>
			by === 'host' ? 'not-your-turn' : act(state, by, action, random),
		seatView: (state, seat) => seatView(state, seat),
		tableView: (state) => tableView(state),
		waitingOn: (state) => waitingOn(state)
	};
}

/** Crooked Council and Dry County in the room (core/party/registry.ts). */
export const CROOKED_COUNCIL: ElectionParty = electionParty(electionRules('crooked-council')!);
export const DRY_COUNTY: ElectionParty = electionParty(electionRules('dry-county')!);
