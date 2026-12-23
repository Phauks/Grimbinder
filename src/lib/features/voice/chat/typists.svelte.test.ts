import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TYPING_EVERY_MS, TYPING_SHOWN_MS } from '#lib/core/sync/chat-typing.ts';
import { Typists } from './typists.svelte.ts';

beforeEach(() => void vi.useFakeTimers({ now: 1_000_000 }));
afterEach(() => void vi.useRealTimers());

describe('who types', () => {
	it('shows by chat, in the order they began, until their app stops saying so', () => {
		const typists = new Typists(() => {});
		typists.add('room', 'ann');
		vi.advanceTimersByTime(TYPING_EVERY_MS);
		typists.add('room', 'bob');
		typists.add('room', 'ann');
		expect(typists.in('room')).toEqual(['ann', 'bob']);
		expect(typists.in('bob')).toEqual([]);
		vi.advanceTimersByTime(TYPING_SHOWN_MS);
		expect(typists.in('room')).toEqual([]);
	});

	it('goes when their line comes, and with the chat', () => {
		const typists = new Typists(() => {});
		typists.add('room', 'ann');
		typists.add('room', 'bob');
		typists.add('cat', 'cat');
		typists.remove('room', 'ann');
		expect(typists.in('room')).toEqual(['bob']);
		typists.clear('room');
		expect(typists.in('room')).toEqual([]);
		expect(typists.in('cat')).toEqual(['cat']);
	});
});

describe('saying that you type', () => {
	const teller = () => {
		const said: string[] = [];
		const typists = new Typists((chat, stop) => said.push(stop ? `${chat} stop` : chat));
		return { said, typists };
	};

	it('goes at once, then every few seconds, and at once again after sending', () => {
		const { said, typists } = teller();
		typists.typed('room', 'H');
		typists.typed('room', 'He');
		expect(said).toEqual(['room']);
		vi.advanceTimersByTime(TYPING_EVERY_MS);
		typists.typed('room', 'Hello');
		expect(said).toEqual(['room', 'room']);
		typists.sent();
		typists.typed('room', '');
		typists.typed('room', 'A');
		expect(said).toEqual(['room', 'room', 'room']);
	});

	it('stops when the field is emptied, unless it no longer shows', () => {
		const { said, typists } = teller();
		typists.typed('room', '  ');
		expect(said).toEqual([]);
		typists.typed('room', 'A');
		typists.typed('room', '');
		typists.stopped('room');
		expect(said).toEqual(['room', 'room stop']);
		typists.typed('room', 'A');
		vi.advanceTimersByTime(TYPING_SHOWN_MS);
		typists.stopped('room');
		expect(said).toEqual(['room', 'room stop', 'room']);
	});
});
