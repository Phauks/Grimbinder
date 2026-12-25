import { describe, expect, it } from 'vitest';
import { MAX_MESSAGES_PER_MEMBER } from './room-messages.ts';
import { gameOver, join, newRoom, publish, sendMessage, setInbox, type RoomState } from './room.ts';
import { CHAT_AFTER_MS, CHAT_MAX_MS, chatKept, keepsPrivateChat } from './slow-chat.ts';
import { followSlowGame, nextSlowMoment, passSlowMoment } from './slow-room.ts';

/** A room with Alex, whose game is slow or not. */
function room(slow = true): RoomState {
	const table = { seats: [], ...(slow ? { slow: { days: 1, nights: 1 } as const } : {}) };
	return publish(join(setInbox(newRoom('hash'), true), 'alex')!, 'g1', table);
}

describe('how long a room keeps its chat', () => {
	it('only a slow game keeps private messages, and until a week after it ends', () => {
		expect(keepsPrivateChat(room(false))).toBe(false);
		expect(chatKept(gameOver(room(false), 'g1'))).toBeUndefined();

		const over = followSlowGame(gameOver(room(), 'g1'), 1000);
		expect(keepsPrivateChat(over)).toBe(true);
		const end = 1000 + CHAT_AFTER_MS;
		expect(nextSlowMoment(over)).toBe(end);
		expect(passSlowMoment(over, end - 1)).toBe(over);
		const later = passSlowMoment(sendMessage(over, 'alex', 'Good game', 2000, 'm1'), end);
		expect(later.messages).toBeUndefined();
		expect(chatKept(later)).toBeUndefined();
		// The Storyteller's device sends the end again: nothing starts over.
		expect(chatKept(followSlowGame(later, end + 1))).toBeUndefined();
		// Another game on the table is another chat.
		expect(keepsPrivateChat(followSlowGame(publish(later, 'g2', room().public!), end))).toBe(true);
	});

	it('no message of the Storyteller chat outlasts the most a room keeps one', () => {
		let r = sendMessage(room(), 'alex', 'First', 1000, 'm1');
		r = sendMessage(r, 'alex', 'Second', 2000, 'm2');
		expect(nextSlowMoment(r)).toBe(1000 + CHAT_MAX_MS);
		r = passSlowMoment(r, 1000 + CHAT_MAX_MS);
		expect(r.messages?.map((m) => m.id)).toEqual(['m2']);
	});

	it('the oldest make way for a new one', () => {
		let r = room();
		const HOUR = 3_600_000;
		for (let i = 0; i <= MAX_MESSAGES_PER_MEMBER; i++)
			r = sendMessage(r, 'alex', `Message ${i}`, i * HOUR, `m${i}`);
		expect(r.messages).toHaveLength(MAX_MESSAGES_PER_MEMBER);
		expect(r.messages![0].id).toBe('m1');
	});
});
