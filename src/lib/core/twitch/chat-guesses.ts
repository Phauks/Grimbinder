/**
 * A Twitch chat guesses who is on the hidden team, or who will win a game with none (plan M227):
 * viewers type `!guess` and a name or a seat's number, and each viewer's last guess counts. The streamer's own device reads the chat and counts; only the
 * totals leave it (core/stream), never who said what.
 */
import { foldForSearch } from '../text/fold.ts';

/** Someone chat may name: `name` only of a person who said yes to being streamed. */
export interface ChatSeat {
	seatId: string;
	number: number;
	name?: string;
}

/** What viewers type before a name: `!guess` suits any game, and `!evil` still counts. */
const GUESS = /^!(?:evil|guess)\s+(.+)$/iu;
/** What is being played: its script, in a game that has one. */
const GAME = /^!(?:game|script)\b/iu;

export type ChatCommand = { kind: 'guess'; who: string } | { kind: 'game' };

export function chatCommand(text: string): ChatCommand | undefined {
	const line = text.trim();
	const who = GUESS.exec(line)?.[1];
	if (who) return { kind: 'guess', who };
	return GAME.test(line) ? { kind: 'game' } : undefined;
}

/** Letters and digits alone, so "@Dev!" and "dev" are the same. */
const plain = (text: string): string => foldForSearch(text).replace(/[^\p{L}\p{N}]/gu, '');

/**
 * The seat `who` names: its number, its player's name, or a start of one that fits nobody else.
 * A number is always a seat, so nobody's name can take another seat's guesses.
 */
export function namedSeat(who: string, seats: readonly ChatSeat[]): string | undefined {
	const asked = plain(who);
	if (!asked) return undefined;
	if (/^\d+$/.test(asked)) return seats.find((s) => s.number === Number(asked))?.seatId;
	const named = seats.flatMap(({ seatId, name }) => (name ? [{ seatId, name: plain(name) }] : []));
	const exact = named.filter((s) => s.name === asked);
	const fits = exact.length ? exact : named.filter((s) => s.name.startsWith(asked));
	return fits.length === 1 ? fits[0].seatId : undefined;
}

/** The most viewers counted in one game; past it, only those already counted may change theirs. */
const MOST_VIEWERS = 50_000;

/** What the room is told: how many guessed, and how many of them each seat. */
export interface ChatTotals {
	voters: number;
	seats: Record<string, number>;
}

/** One game's guesses, by viewer. On the streamer's device, and gone with the page. */
export class ChatTally {
	readonly #by = new Map<string, string>();

	/** `true` when the totals changed. */
	guess(viewer: string, seatId: string): boolean {
		const last = this.#by.get(viewer);
		if (last === seatId || (last === undefined && this.#by.size >= MOST_VIEWERS)) return false;
		this.#by.set(viewer, seatId);
		return true;
	}

	totals(): ChatTotals {
		const seats: Record<string, number> = {};
		for (const seatId of this.#by.values()) seats[seatId] = (seats[seatId] ?? 0) + 1;
		return { voters: this.#by.size, seats };
	}
}

/** Each seat's share of the guesses, in whole percents; a seat nobody named has none. */
export function guessShares({ voters, seats }: ChatTotals): Record<string, number> {
	return Object.fromEntries(
		Object.entries(seats).flatMap(([seatId, count]) =>
			voters && count ? [[seatId, Math.round((count / voters) * 100)]] : []
		)
	);
}

/** The seats most named, best first. */
export function topGuesses(totals: ChatTotals, most: number): { seatId: string; share: number }[] {
	return Object.entries(guessShares(totals))
		.map(([seatId, share]) => ({ seatId, share }))
		.sort((a, b) => b.share - a.share)
		.slice(0, most);
}
