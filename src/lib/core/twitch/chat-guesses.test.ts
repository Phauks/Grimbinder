import { describe, expect, it } from 'vitest';
import {
	chatCommand,
	ChatTally,
	guessShares,
	namedSeat,
	topGuesses,
	type ChatSeat
} from './chat-guesses.ts';

const SEATS: ChatSeat[] = [
	{ seatId: 'a', number: 1, name: 'Dev' },
	{ seatId: 'b', number: 2, name: 'Zoë Ray' },
	{ seatId: 'c', number: 3 },
	{ seatId: 'd', number: 4, name: 'Devon' },
	{ seatId: 'e', number: 5, name: '3' }
];

describe('what a viewer types', () => {
	it('is a guess, a question for the script, or just talk', () => {
		expect(chatCommand('!evil Dev')).toEqual({ kind: 'guess', who: 'Dev' });
		expect(chatCommand('  !GUESS  zoe ray ')).toEqual({ kind: 'guess', who: 'zoe ray' });
		expect(chatCommand('!script')).toEqual({ kind: 'game' });
		expect(chatCommand('!game')).toEqual({ kind: 'game' });
		for (const talk of ['!evil', 'I say !evil Dev', '!evildoer Dev', '!scripts', 'hello'])
			expect(chatCommand(talk)).toBeUndefined();
	});

	it('names a seat by its number, a name, or the start of one name', () => {
		const seat = (who: string) => namedSeat(who, SEATS);
		expect(seat('dev')).toBe('a');
		expect(seat('@Devon!')).toBe('d');
		expect(seat('zoe')).toBe('b');
		expect(seat('ZOERAY')).toBe('b');
		expect(seat('#3')).toBe('c');
		expect(seat('de')).toBeUndefined();
		expect(seat('9')).toBeUndefined();
		expect(seat('?')).toBeUndefined();
	});

	it('finds nobody by the name of someone who stays a number', () => {
		// Seat 3 is Priya, who said no: the stream, and so the chat, never has the name.
		for (const who of ['Priya', 'pri', 'p']) expect(namedSeat(who, SEATS)).toBeUndefined();
	});
});

describe('counting', () => {
	it('keeps each viewer’s last guess', () => {
		const tally = new ChatTally();
		expect(tally.guess('v1', 'a')).toBe(true);
		expect(tally.guess('v1', 'a')).toBe(false);
		tally.guess('v2', 'a');
		tally.guess('v3', 'b');
		expect(tally.guess('v1', 'b')).toBe(true);
		expect(tally.totals()).toEqual({ voters: 3, seats: { a: 1, b: 2 } });
		expect(guessShares(tally.totals())).toEqual({ a: 33, b: 67 });
		expect(topGuesses(tally.totals(), 1)).toEqual([{ seatId: 'b', share: 67 }]);
	});

	it('has no shares before anyone guesses', () => {
		expect(guessShares(new ChatTally().totals())).toEqual({});
	});
});
