import { describe, expect, it } from 'vitest';
import { movedLink, moveLink, parseMovedHash, parseMoveHash } from './room-move-links.ts';
import { isMoveId, lockBox, movePath, openBox, parseMovePath, ticketOf } from './room-move.ts';

const SECRET = 'ab'.repeat(32);
const buffer = (bytes: Uint8Array) => bytes.slice().buffer as ArrayBuffer;

describe('the link that moves someone', () => {
	it('holds the room and the secret in its hash', () => {
		const link = new URL(moveLink('670214', SECRET), 'https://saloon.test');
		expect(link.search).toBe('');
		expect(link.pathname).toBe('/');
		const nothing = { mic: false, camera: false, runs: false };
		expect(parseMoveHash(link.hash)).toEqual({ code: '670214', secret: SECRET, bringing: nothing });
	});

	it('says what it brings, for the question on the other side', () => {
		const bringing = { mic: true, camera: false, runs: true };
		const { hash } = new URL(moveLink('670214', SECRET, bringing), 'https://saloon.test');
		expect(parseMoveHash(hash)?.bringing).toEqual(bringing);
	});

	it.each(['', '#room=670214', '#move=670214', `#move=670214.${SECRET}00`, '#move=670214.zz'])(
		'is not %o',
		(hash) => expect(parseMoveHash(hash)).toBeUndefined()
	);

	it('gives the room a ticket that is not the secret', async () => {
		const ticket = await ticketOf(SECRET);
		expect(isMoveId(ticket)).toBe(true);
		expect(SECRET).not.toContain(ticket.slice(0, 8));
		expect(await ticketOf('cd'.repeat(32))).not.toBe(ticket);
	});
});

describe('the box', () => {
	it('opens with the secret and nonce it was locked with', async () => {
		const box = buffer(await lockBox('seat 3, Trevor’s notes', SECRET, '12'));
		expect(await openBox(box, SECRET, '12')).toBe('seat 3, Trevor’s notes');
		expect(new TextDecoder().decode(box)).not.toContain('seat 3');
	});

	it('stays shut to anything else', async () => {
		const locked = await lockBox('notes', SECRET);
		expect(await openBox(buffer(locked), 'cd'.repeat(32))).toBeUndefined();
		expect(await openBox(buffer(locked), SECRET, '12')).toBeUndefined();
		expect(await openBox(buffer(locked.subarray(0, 5)), SECRET)).toBeUndefined();
		locked[locked.length - 1] ^= 1;
		expect(await openBox(buffer(locked), SECRET)).toBeUndefined();
	});
});

it('reads back its own paths', () => {
	const id = crypto.randomUUID();
	expect(parseMovedHash(new URL(movedLink('670214'), 'https://a.example').hash)).toBe('670214');
	expect(parseMovedHash('#moved=1/../x')).toBeUndefined();
	expect(parseMovePath(movePath('670214'))).toEqual({ code: '670214' });
	expect(parseMovePath(movePath('670214', id))).toEqual({ code: '670214', id });
	expect(parseMovePath('/api/room/670214/moves')).toBeUndefined();
});
