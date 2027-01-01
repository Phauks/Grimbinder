/**
 * A secret choice in the room (Trevor, 2027-01-01: "players had to do rock paper scissors, make
 * sure we have comparability as well for a framework for something like that"): the Storyteller
 * starts one, each player in it chooses on their own device, and every choice is shown at once.
 *
 * What a player chose stays in the room until all have chosen: no device is sent it before, the
 * Storyteller's included, only who has chosen. Then it goes to whoever the choice is for
 * (`seen`): everyone with Public Town and spectators, the players who chose, or the Storyteller
 * alone, in which case nobody else hears that it is going on but the players in it.
 *
 * The Storyteller can choose for a player with no device, who was handed theirs, and can say who
 * won. One lasts for the phase it was started in, as what players are given at night does.
 */
import { readSpec } from '../data/read-spec.ts';
import { SECRET_CHOICE } from '../data/ruleset/parts/secretChoices.ts';
import { checkSecretChoice } from '../data/ruleset/read-secret-choices.ts';
import { Issues } from '../data/validate.ts';
import {
	choose,
	playAgain,
	setWinners,
	told,
	type SecretRound,
	type SecretRoundView,
	type SecretStakes
} from '../secret-choice/round.ts';
import {
	STORYTELLER_CHOOSES,
	type Chooser,
	type SecretChoiceRule
} from '../secret-choice/types.ts';
import type { SeatId } from '#lib/core/model/index.ts';
import type { ClientMessage } from './room-protocol.ts';
import type { RoomState } from './room.ts';
import { STORYTELLER } from './room-voice.ts';

/** The choice the room has going, for the game and phase it was started in. */
export interface RoomSecretChoice extends SecretRound {
	gameId: string;
	phase: string;
}

/** As the Storyteller's device sees it. */
export type SecretChoiceHostView = SecretRoundView & { stakes?: SecretStakes };

/** As anyone else's does: `mine` when this player is in it, and what they chose. */
export type SecretChoiceView = SecretRoundView & { mine?: true; chose?: string };

type SecretChoiceHostMessage =
	/** Starts one, in place of any other. */
	| {
			type: 'secret-choice';
			id: string;
			rule: SecretChoiceRule;
			choosers: Chooser[];
			stakes?: SecretStakes;
	  }
	/** What someone without a device of their own chose, on this one. */
	| { type: 'secret-pick-for'; id: string; round: number; chooser: Chooser; pick: string }
	| { type: 'secret-winner'; id: string; winners: Chooser[] }
	| { type: 'secret-again'; id: string }
	| { type: 'close-secret-choice'; id: string };

type SecretChoicePlayerMessage = {
	type: 'secret-pick';
	id: string;
	round: number;
	pick: string;
};

export type SecretChoiceMessage = SecretChoiceHostMessage | SecretChoicePlayerMessage;

const MAX_ID = 100;
const isId = (value: unknown): value is string =>
	typeof value === 'string' && value.length > 0 && value.length <= MAX_ID;

const phaseOf = (room: RoomState): string => JSON.stringify(room.public?.now ?? null);
const seatsOf = (room: RoomState): SeatId[] => room.public?.seats.map((s) => s.seatId) ?? [];

/** The choice going on, while its game and phase are. */
function live(room: RoomState): RoomSecretChoice | undefined {
	const now = room.secretChoice;
	if (!now || now.gameId !== room.gameId || room.ended?.gameId === room.gameId) return undefined;
	return now.phase === phaseOf(room) ? now : undefined;
}

function withChoice(room: RoomState, choice: RoomSecretChoice | undefined): RoomState {
	const { secretChoice: _was, ...rest } = room;
	void _was;
	return choice ? { ...rest, secretChoice: choice } : rest;
}

/** Forgets one whose game or phase is over. */
export const keepSecretChoice = (room: RoomState): RoomState =>
	room.secretChoice && !live(room) ? withChoice(room, undefined) : room;

function readRule(raw: unknown): SecretChoiceRule | undefined {
	const issues = new Issues();
	const rule = readSpec(SECRET_CHOICE, raw, 'rule', issues, undefined);
	if (rule) checkSecretChoice(rule, (key, message) => issues.add(key, message));
	return issues.list.length ? undefined : rule;
}

function start(
	room: RoomState,
	message: Extract<SecretChoiceHostMessage, { type: 'secret-choice' }>
): RoomState {
	const { id, stakes } = message;
	const rule = readRule(message.rule);
	if (!rule || !isId(id) || !room.gameId || room.ended?.gameId === room.gameId) return room;
	const seats = seatsOf(room);
	const asked = Array.isArray(message.choosers) ? message.choosers : [];
	const choosers = [...new Set<Chooser>(asked)].filter(
		(c) => c === STORYTELLER_CHOOSES || seats.includes(c)
	);
	if (!choosers.length) return room;
	const decides =
		stakes && choosers.includes(stakes.seatId) && isId(stakes.savedBy)
			? { stakes: { seatId: stakes.seatId, savedBy: stakes.savedBy } }
			: {};
	return withChoice(room, {
		...{ id, rule, choosers, round: 1, picks: {}, ...decides },
		gameId: room.gameId,
		phase: phaseOf(room)
	});
}

/**
 * A message about a secret choice, from `by` (the Storyteller, or a player's member id): the room
 * as it becomes, or `undefined` for any other message.
 */
export function secretChoiceMessage(
	room: RoomState,
	by: string,
	message: ClientMessage
): RoomState | undefined {
	const host = by === STORYTELLER;
	const change = (step: (now: RoomSecretChoice) => SecretRound): RoomState => {
		const now = live(room);
		if (!now || !('id' in message) || now.id !== message.id) return room;
		const next = step(now);
		return next === now
			? room
			: withChoice(room, { ...next, gameId: now.gameId, phase: now.phase });
	};
	const pick = (chooser: Chooser | undefined, round: unknown, what: unknown) =>
		change((now) =>
			chooser && now.round === round ? choose(now, chooser, what, seatsOf(room)) : now
		);
	switch (message.type) {
		case 'secret-choice':
			return host ? start(room, message) : room;
		case 'secret-pick-for':
			return host ? pick(message.chooser, message.round, message.pick) : room;
		case 'secret-pick':
			if (host) return room;
			return pick(room.members.find((m) => m.memberId === by)?.seatId, message.round, message.pick);
		case 'secret-winner':
			if (!host || !Array.isArray(message.winners)) return room;
			return change((now) => setWinners(now, message.winners));
		case 'secret-again':
			return host ? change(playAgain) : room;
		case 'close-secret-choice':
			return host && room.secretChoice?.id === message.id ? withChoice(room, undefined) : room;
	}
	return undefined;
}

const seenOf = ({ gameId: _game, phase: _phase, ...round }: RoomSecretChoice): SecretRoundView => {
	void _game;
	void _phase;
	return told(round);
};

export function secretChoiceHostView(room: RoomState): SecretChoiceHostView | undefined {
	const now = live(room);
	return now && { ...seenOf(now), ...(now.stakes ? { stakes: now.stakes } : {}) };
}

/** As `seatId`'s player sees it, or with none given, as the whole town does. */
export function secretChoiceView(room: RoomState, seatId?: SeatId): SecretChoiceView | undefined {
	const now = live(room);
	if (!now) return undefined;
	const mine = !!seatId && now.choosers.includes(seatId);
	const { seen } = now.rule;
	if (!mine && seen !== 'everyone') return undefined;
	// Only the Storyteller hears what came of it.
	if (seen === 'host' && now.outcome) return undefined;
	const chose = mine && !now.outcome ? now.picks[seatId] : undefined;
	return {
		...seenOf(now),
		...(mine ? { mine } : {}),
		...(chose !== undefined ? { chose } : {})
	};
}
