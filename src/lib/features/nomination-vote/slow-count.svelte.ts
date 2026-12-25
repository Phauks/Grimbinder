/**
 * The Storyteller's side of a slow game's votes (plan M198): the room holds them all day, with
 * this app open or closed (core/sync/slow-votes.ts). Here each nomination goes in the day's log
 * once it is heard, and the votes are recorded once the day's time is up.
 */
import { untrack } from 'svelte';
import type { CharacterLookup, DayLog, Game, SeatId } from '#lib/core/model/index.ts';
import {
	todaysNominations,
	type Nomination,
	type NominationPair
} from '#lib/core/rules/day/nominations.ts';
import { voteWorth } from '#lib/core/rules/day/vote-weights.ts';
import { blockThreshold } from '#lib/core/rules/day/voting.ts';
import type { SlowVote } from '#lib/core/sync/slow-votes.ts';
import type { Grimoire } from '#lib/features/grimoire/grimoire.svelte.ts';
import { roomHost } from '#lib/features/room/host.svelte.ts';

/** The day of `game` that the room's votes are on, and the votes; none once its board moved on. */
function votesOf(game: Game) {
	const { slowVotes, phase } = roomHost();
	const now = phase.forPlayers(game.gameId);
	const { stage } = phase;
	if (!slowVotes || stage?.kind !== 'day' || slowVotes.gameId !== game.gameId) return undefined;
	if (!now || (now.kind !== 'day' && now.kind !== 'town') || now.number !== slowVotes.day)
		return undefined;
	return { ...slowVotes, stage };
}

/** The room's vote on a nomination of today, while hands may still change. */
function openVoteOn(game: Game, nomination: Nomination): SlowVote | undefined {
	const now = votesOf(game);
	return now && !now.stage.over ? voteOn(now.votes, nomination) : undefined;
}

const voteOn = (votes: readonly SlowVote[], { nominator, nominee }: NominationPair) =>
	votes.find((v) => v.nominator === nominator && v.nominee === nominee);

/** The nomination a vote is on, in the day's log. */
const entryOf = (log: readonly Nomination[], { nominator, nominee }: NominationPair) =>
	log.findLast((n) => n.nominator === nominator && n.nominee === nominee);

/** Today's log with the hands up now as its votes, so its rows say how each vote stands. */
export function withOpenVotes(game: Game, characters: CharacterLookup): DayLog {
	const { needed } = blockThreshold(game, characters);
	return {
		...game.today,
		entries: game.today.entries.map((entry) => {
			const vote = entry.kind === 'nomination' && openVoteOn(game, entry);
			if (!vote) return entry;
			const count = vote.hands.reduce((sum, s) => sum + voteWorth(game, s, characters), 0);
			return {
				...entry,
				votes: { voters: vote.hands, count, ...(needed === undefined ? {} : { needed }) }
			};
		})
	};
}

/**
 * Sets the hands of an open vote from the Storyteller's device. False when the nomination has no
 * open vote, so its votes are the log's to set.
 */
export function setOpenVote(game: Game, entryId: string, voters: readonly SeatId[]): boolean {
	const entry = todaysNominations(game).find((n) => n.entryId === entryId);
	const vote = entry && openVoteOn(game, entry);
	if (!vote) return false;
	const change = (seatId: SeatId, up: boolean) =>
		roomHost().send({ type: 'nomination-hand', voteId: vote.voteId, seatId, up });
	for (const seatId of vote.hands) if (!voters.includes(seatId)) change(seatId, false);
	for (const seatId of voters) if (!vote.hands.includes(seatId)) change(seatId, true);
	return true;
}

export class SlowCount {
	readonly #grimoire: () => Grimoire;
	/** Votes whose nomination is, or was, in the log here; only read as votes arrive. */
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	readonly #heard = new Set<string>();

	/** `onNominated`: players' nominations were just recorded, for what they set off. */
	constructor(grimoire: () => Grimoire, onNominated: (pair: NominationPair) => void) {
		this.#grimoire = grimoire;
		$effect(() => {
			const now = this.#now;
			const { open, game } = this.#grimoire();
			if (!now || open.viewOnly) return;
			const log = todaysNominations(game);
			untrack(() => {
				for (const vote of now.votes) this.#hear(vote, !!entryOf(log, vote), onNominated);
				this.#record(now);
			});
		});
	}

	readonly #now = $derived.by(() => votesOf(this.#grimoire().game));

	/** Asks to close the day's votes, while any is open: the board's next step then. */
	readonly toClose = $derived.by((): (() => void) | undefined =>
		this.#now?.votes.length && !this.#now.stage.over
			? () => (roomHost().phase.askEnd = true)
			: undefined
	);

	/** A player's nomination goes in the log once; one taken out of it takes its vote along. */
	#hear(vote: SlowVote, logged: boolean, onNominated: (pair: NominationPair) => void): void {
		const { voteId, nominator, nominee } = vote;
		const first = !this.#heard.has(voteId);
		this.#heard.add(voteId);
		if (logged) return;
		const pair = { ...(nominator ? { nominator } : {}), nominee };
		if (first && this.#grimoire().run({ type: 'Nominate', ...pair })) onNominated(pair);
		else roomHost().send({ type: 'close-nomination-vote', voteId });
	}

	/** Records the votes once the day is over, and takes them back when it is given more time. */
	#record({ votes, recorded, stage }: NonNullable<ReturnType<typeof votesOf>>): void {
		const grimoire = this.#grimoire();
		if (recorded === (stage.over ? stage.endsAt : undefined)) return;
		for (const vote of votes) {
			const entry = entryOf(todaysNominations(grimoire.game), vote);
			if (!entry || (!stage.over && !entry.votes)) continue;
			const { entryId } = entry;
			if (!stage.over) grimoire.run({ type: 'RecordVotes', entryId });
			else if (!sameVoters(entry, vote.hands))
				grimoire.run({ type: 'RecordVotes', entryId, voters: [...vote.hands] });
		}
		if (stage.over) roomHost().send({ type: 'slow-votes-recorded' });
	}
}

const sameVoters = ({ votes }: Nomination, hands: readonly SeatId[]) =>
	!!votes && votes.voters.length === hands.length && votes.voters.every((s) => hands.includes(s));
