/**
 * One secret choice while it is played: who chooses, what each has chosen so far, and what came
 * of it. The room keeps it for a game online (core/sync/room-secret-choice.ts), and the
 * Storyteller's device for a game with no room. What anyone chose is told to nobody, the
 * Storyteller included, until all have chosen (`told`): the Storyteller may be playing too.
 */
import type { CharacterId } from '#lib/core/data/index.ts';
import type { SeatId } from '#lib/core/model/index.ts';
import { isPick, secretOutcome, type SecretOutcome } from './outcome.ts';
import type { Chooser, Picks, SecretChoiceRule } from './types.ts';

/** What an execution's choice decides: whose death, and the ability that saves them. */
export interface SecretStakes {
	seatId: SeatId;
	savedBy: CharacterId;
}

export interface SecretRound {
	id: string;
	rule: SecretChoiceRule;
	choosers: Chooser[];
	/** Goes up each time it is played again, so a choice made for the last one is ignored. */
	round: number;
	picks: Picks;
	outcome?: SecretOutcome;
	/** For the Storyteller alone. */
	stakes?: SecretStakes;
}

/** A round as someone allowed to watch it sees it. */
export type SecretRoundView = Omit<SecretRound, 'picks' | 'stakes'> & {
	/** Who has chosen, until everyone has. */
	ready: Chooser[];
	/** What everyone chose, once all have. */
	picks?: Picks;
};

/** `chooser` chooses; the last one ends the round. The round itself when it can't be taken. */
export function choose(
	round: SecretRound,
	chooser: Chooser,
	pick: unknown,
	seats: readonly string[]
): SecretRound {
	if (round.outcome || !round.choosers.includes(chooser) || round.picks[chooser] !== undefined)
		return round;
	if (!isPick(round.rule, pick, seats)) return round;
	const picks = { ...round.picks, [chooser]: pick as string };
	const all = round.choosers.every((c) => picks[c] !== undefined);
	return { ...round, picks, ...(all ? { outcome: secretOutcome(round.rule, picks) } : {}) };
}

/** The Storyteller says who won, as when they played with their hands; none is a draw. */
export function setWinners(round: SecretRound, winners: readonly unknown[]): SecretRound {
	const known = round.choosers.filter((c) => winners.includes(c));
	const outcome: SecretOutcome = { winners: known, byHand: true };
	if (!known.length) outcome.draw = true;
	return { ...round, picks: {}, outcome };
}

export function playAgain(round: SecretRound): SecretRound {
	const { outcome: _over, ...rest } = round;
	void _over;
	return { ...rest, picks: {}, round: round.round + 1 };
}

/** What may be told of it: who has chosen, and what only once all have. */
export function told({ picks, stakes: _secret, ...round }: SecretRound): SecretRoundView {
	void _secret;
	const ready = round.choosers.filter((c) => picks[c] !== undefined);
	const shown = round.outcome && !round.outcome.byHand;
	return { ...round, ready, ...(shown ? { picks } : {}) };
}

/** Whether the player whose execution it decides lives: they die only if they lose. */
export const isSaved = ({ outcome, stakes }: Pick<SecretRound, 'outcome' | 'stakes'>): boolean =>
	!!stakes && (!!outcome?.draw || !!outcome?.winners.includes(stakes.seatId));
