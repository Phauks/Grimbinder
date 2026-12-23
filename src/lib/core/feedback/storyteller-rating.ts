/**
 * A Storyteller's public rating (Trevor, 2026-12-23, option A: beside their name in Public
 * games and on their profile, never a ranked list). Players rate the Storyteller apart from the
 * game. The Storyteller's account keeps each signed-in, seated player's answer for each game
 * under a code of its own, never who gave it, and shows the rating only once the Storyteller
 * turns it on and enough people have answered.
 */
import { ACCOLADES, isRating, type AccoladeId, type GameFeedback } from './feedback.ts';

/** What one player gave the Storyteller for one game; `by` is their code (`voterCode`). */
export interface StorytellerVote {
	by: string;
	rating?: number;
	accolades: AccoladeId[];
}

/** A vote as kept, with its game and when it last changed. */
export interface KeptVote extends StorytellerVote {
	game: string;
	at: number;
}

/** What anyone may see of a Storyteller's rating. */
export interface StorytellerRating {
	/** The average to one decimal. */
	rating: number;
	/** How many people rated, each counted once whatever their number of games. */
	players: number;
	games: number;
	/** Each accolade given, most given first. */
	accolades: { id: AccoladeId; count: number }[];
}

/** How much a Storyteller has been rated so far. */
export interface RatingProgress {
	ratings: number;
	players: number;
	games: number;
}

/**
 * Fewer than any of these and nothing shows, so an average is never one or two people's word.
 * Someone who watches it change can still work out the newest rating.
 */
export const RATING_NEEDS: RatingProgress = { ratings: 10, players: 5, games: 3 };

/** Votes are kept for this long, so a rating says how someone runs games now. */
export const VOTE_MS = 2 * 365 * 24 * 60 * 60 * 1000;

export const VOTER_CODE = /^[0-9a-f]{64}$/;

/** What `feedback` gives the Storyteller; a rating of the game itself is no part of it. */
export function voteOf(by: string, { storyteller, accolades }: GameFeedback): StorytellerVote {
	return { by, ...(storyteller === undefined ? {} : { rating: storyteller }), accolades };
}

/** A vote as the room sent it, checked; undefined when it isn't one. */
export function parseVote(raw: unknown): StorytellerVote | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const { by, rating, accolades } = raw as Record<string, unknown>;
	if (typeof by !== 'string' || !VOTER_CODE.test(by) || !Array.isArray(accolades)) return undefined;
	if (rating !== undefined && !isRating(rating)) return undefined;
	return {
		by,
		...(rating === undefined ? {} : { rating }),
		accolades: ACCOLADES.map((a) => a.id).filter((id) => accolades.includes(id))
	};
}

type RatedVote = KeptVote & { rating: number };
const rated = (votes: readonly KeptVote[]) =>
	votes.filter((v): v is RatedVote => v.rating !== undefined);

export function ratingProgress(votes: readonly KeptVote[]): RatingProgress {
	const counted = rated(votes);
	return {
		ratings: counted.length,
		players: new Set(counted.map((v) => v.by)).size,
		games: new Set(counted.map((v) => v.game)).size
	};
}

/**
 * The rating to show, or undefined while too few people have answered. Each person counts once,
 * by the latest rating they gave, so one with a grudge can't weigh more by playing often.
 */
export function storytellerRating(votes: readonly KeptVote[]): StorytellerRating | undefined {
	const { ratings, players, games } = ratingProgress(votes);
	if (
		ratings < RATING_NEEDS.ratings ||
		players < RATING_NEEDS.players ||
		games < RATING_NEEDS.games
	)
		return undefined;
	const latest = new Map<string, RatedVote>();
	for (const vote of rated(votes)) {
		const known = latest.get(vote.by);
		if (!known || vote.at > known.at) latest.set(vote.by, vote);
	}
	const sum = [...latest.values()].reduce((total, vote) => total + vote.rating, 0);
	return {
		rating: Math.round((sum / latest.size) * 10) / 10,
		players,
		games,
		accolades: ACCOLADES.map(({ id }) => ({
			id,
			count: votes.filter((v) => v.accolades.includes(id)).length
		}))
			.filter((a) => a.count > 0)
			.sort((a, b) => b.count - a.count)
	};
}
