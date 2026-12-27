import { describe, expect, it } from 'vitest';
import type { ChatEvent, ChatLine } from '#lib/core/sync/chat-lines.ts';
import { eventWords } from './chat-events.ts';

const names = { ann: 'Ann', ben: 'Ben', cat: 'Cat' };
const says = (from: string, event: ChatEvent, text = '') =>
	eventWords({ id: '1', from, text, at: 1, scope: 'account', event } as ChatLine, 'ben', names);

describe('what a chat says happened', () => {
	it('names who did it and who it was about, and calls this account you', () => {
		expect(says('ann', { kind: 'started', who: ['ben', 'cat'] })).toBe(
			'Ann started this chat with Cat and you'
		);
		expect(says('ben', { kind: 'asked', who: ['cat'] })).toBe('You asked Cat to join');
		expect(says('ann', { kind: 'asked', who: ['cat'], history: true })).toBe(
			'Ann asked Cat to join, with earlier messages'
		);
		expect(says('cat', { kind: 'joined' })).toBe('Cat joined');
		expect(says('ben', { kind: 'left' })).toBe('You left');
	});

	it('says a new name, or that there is none now', () => {
		expect(says('ann', { kind: 'named' }, 'Friday')).toBe('Ann named the chat Friday');
		expect(says('ann', { kind: 'named' })).toBe('Ann removed the chat’s name');
	});

	it('says that people added later may see what was written', () => {
		expect(says('', { kind: 'history' })).toBe('People added later may see earlier messages.');
	});
});
