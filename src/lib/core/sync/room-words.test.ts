import { describe, expect, it } from 'vitest';
import { stoppedInMessage, withoutStoppedNames } from './room-words.ts';

describe('words stopped in a room', () => {
	it.each([
		[{ type: 'request', name: 'Faggot' }],
		[{ type: 'message', text: 'you faggot' }],
		[{ type: 'message-edit', id: 'x', text: 'you faggot' }],
		[{ type: 'storyteller-message', memberId: 'x', text: 'you faggot' }],
		[{ type: 'voice-chat', text: 'you faggot' }],
		[{ type: 'voice-chat-edit', id: 'x', text: 'you faggot' }],
		[{ type: 'voice-open-room', name: 'faggot corner' }],
		[{ type: 'count-off', first: { name: 'faggot' } }],
		[{ type: 'listing', listing: { name: 'Fun', description: 'no faggots' } }],
		[{ type: 'party-act', action: { type: 'answer', at: 1, text: 'a faggot' } }],
		[{ type: 'waiting-voice', message: { type: 'voice-chat', text: 'a faggot' } }]
	])('finds it in %j', (message) => {
		expect(stoppedInMessage(message)).toMatch(/faggots?/i);
	});

	it.each([
		[{ type: 'voice-chat', text: 'Fuck, I voted for the wrong one' }],
		[{ type: 'listing', listing: null }],
		[{ type: 'seat', memberId: 'faggot', seatId: 's1' }],
		[{ type: 'toString' }],
		[undefined]
	])('lets %j through', (message) => {
		expect(stoppedInMessage(message)).toBeUndefined();
	});

	it("leaves only that seat's name blank", () => {
		expect(
			withoutStoppedNames([
				{ seatId: '1', playerName: 'Ann' },
				{ seatId: '2', playerName: 'faggot' },
				{ seatId: '3' }
			]).map((seat) => seat.playerName)
		).toEqual(['Ann', undefined, undefined]);
	});
});
