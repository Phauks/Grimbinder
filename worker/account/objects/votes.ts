/**
 * What players gave this account for the games it told (core/feedback/storyteller-rating.ts),
 * one row a player and game, under a code that says nothing about who. Kept with the account, so
 * deleting it takes them along.
 */
import {
	parseVote,
	ratingProgress,
	storytellerRating,
	VOTE_MS,
	type AccoladeId,
	type KeptVote,
	type RatingProgress,
	type StorytellerRating
} from '../../../src/lib/core/feedback/index.ts';
import { sharesRating } from './look.ts';

export const VOTES_TABLE = `
	CREATE TABLE IF NOT EXISTS storyteller_vote (
		game TEXT NOT NULL,
		by_code TEXT NOT NULL,
		rating REAL,
		accolades TEXT NOT NULL,
		at INTEGER NOT NULL,
		PRIMARY KEY (game, by_code)
	);
`;

/** Players at most in one game, so one message can't add more. */
const MAX_VOTES = 30;

/** Votes past their time go: as any are kept or read, and in the nightly job for the rest. */
export function dropOldVotes(sql: SqlStorage, now: number): void {
	sql.exec('DELETE FROM storyteller_vote WHERE at < ?', now - VOTE_MS);
}

/** Keeps a game's votes; one with nothing in it any more goes. */
export function keepVotes(
	sql: SqlStorage,
	game: string,
	raw: readonly unknown[],
	now: number
): void {
	dropOldVotes(sql, now);
	for (const each of raw.slice(0, MAX_VOTES)) {
		const vote = parseVote(each);
		if (!vote) continue;
		if (vote.rating === undefined && vote.accolades.length === 0) {
			sql.exec('DELETE FROM storyteller_vote WHERE game = ? AND by_code = ?', game, vote.by);
			continue;
		}
		const rating = vote.rating ?? null;
		const accolades = JSON.stringify(vote.accolades);
		// Sent again unchanged, as every answer in the room sends all, it keeps its time.
		sql.exec(
			`INSERT INTO storyteller_vote (game, by_code, rating, accolades, at) VALUES (?, ?, ?, ?, ?)
			 ON CONFLICT (game, by_code) DO UPDATE SET rating = excluded.rating,
			   accolades = excluded.accolades, at = excluded.at
			 WHERE rating IS NOT excluded.rating OR accolades IS NOT excluded.accolades`,
			game,
			vote.by,
			rating,
			accolades,
			now
		);
	}
}

function readVotes(sql: SqlStorage, now: number): KeptVote[] {
	dropOldVotes(sql, now);
	return sql
		.exec<{ game: string; by_code: string; rating: number | null; accolades: string; at: number }>(
			'SELECT * FROM storyteller_vote ORDER BY at'
		)
		.toArray()
		.map((row) => ({
			by: row.by_code,
			game: row.game,
			at: row.at,
			accolades: JSON.parse(row.accolades) as AccoladeId[],
			...(row.rating === null ? {} : { rating: row.rating })
		}));
}

/** The rating as anyone may see it: only while the account shares one, is 18 or over and has enough. */
export function publicRating(
	sql: SqlStorage,
	adult: boolean,
	now: number
): StorytellerRating | undefined {
	return adult && sharesRating(sql) ? storytellerRating(readVotes(sql, now)) : undefined;
}

/** How much the account has been rated, for its own Profile. */
export function ratingSoFar(sql: SqlStorage, now: number): RatingProgress {
	return ratingProgress(readVotes(sql, now));
}

/** For Download my data: never the codes, which say which ratings came from one player. */
export function exportedVotes(sql: SqlStorage, now: number): Omit<KeptVote, 'by'>[] {
	return readVotes(sql, now).map(({ game, at, rating, accolades }) => ({
		game,
		at,
		...(rating === undefined ? {} : { rating }),
		accolades
	}));
}
