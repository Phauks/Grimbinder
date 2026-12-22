import { describe, expect, it } from 'vitest';
import type { SeatId } from '#lib/core/model/index.ts';
import type { PublicGameState } from './public-projection.ts';
import {
	askTransfer,
	checkTransfer,
	closeTransfer,
	completeTransfer,
	dropAsk,
	hostView,
	join,
	makeTransferCode,
	newRoom,
	offeredTransfer,
	offerTransfer,
	offerTransferToMember,
	openTransfer,
	publish,
	seat,
	setName,
	transferCheck,
	transferDetails,
	TRANSFER_MS,
	type RoomState
} from './room.ts';

const s = (id: string) => id as SeatId;
const CODE_HASH = 'a'.repeat(64);
const OTHER_HASH = 'b'.repeat(64);

function table(): PublicGameState {
	return {
		storytellerName: 'Trevor',
		seats: ['a', 'b', 'c'].map((id, i) => ({ seatId: s(id), seatNumber: i + 1, dead: false })),
		today: { nominations: [], executions: [] },
		now: { kind: 'night', number: 3 }
	};
}

/** Trevor's room with Alex seated and Sam watching, game g1. */
function room(): RoomState {
	let r = publish(newRoom('old-host'), 'g1', table());
	r = seat(setName(join(r, 'alex')!, 'alex', { name: 'Alex' }), 'alex', 'a');
	return setName(join(r, 'sam')!, 'sam', { name: 'Sam' });
}

describe('room transfer', () => {
	it('makes eight-digit codes, unlike a six-digit room code, keeping leading zeros', () => {
		expect(makeTransferCode(() => 0)).toBe('00000000');
		expect(makeTransferCode(() => 0.0123456789)).toBe('01234567');
		expect(makeTransferCode(() => 0.999999999)).toBe('99999999');
	});

	it('opens for two minutes, and a switch change keeps the time and tries', () => {
		const opened = openTransfer(room(), CODE_HASH, false, 1000);
		expect(opened.transfer).toEqual({
			codeHash: CODE_HASH,
			endsAt: 1000 + TRANSFER_MS,
			tries: 0,
			bringGame: false
		});
		const wrong = checkTransfer(opened, OTHER_HASH, 2000).room;
		const changed = openTransfer(wrong, CODE_HASH, true, 5000);
		expect(changed.transfer).toMatchObject({
			endsAt: 1000 + TRANSFER_MS,
			tries: 1,
			bringGame: true
		});
		// A new code starts again.
		expect(openTransfer(wrong, OTHER_HASH, true, 5000).transfer).toMatchObject({
			endsAt: 5000 + TRANSFER_MS,
			tries: 0
		});
	});

	it('ignores a malformed hash', () => {
		const r = room();
		expect(openTransfer(r, 'not a hash', true, 0)).toBe(r);
	});

	it('shows the Storyteller how long is left', () => {
		const opened = openTransfer(room(), CODE_HASH, false, 0);
		expect(hostView(opened).transfer).toEqual({ endsAt: TRANSFER_MS, tries: 0 });
		expect(hostView(closeTransfer(opened)).transfer).toBeUndefined();
	});

	it('accepts the right code while it is open', () => {
		const opened = openTransfer(room(), CODE_HASH, false, 0);
		expect(checkTransfer(opened, CODE_HASH, TRANSFER_MS - 1)).toEqual({ ok: true, room: opened });
	});

	it('ends after three wrong codes, so a code cannot be guessed', () => {
		let r = openTransfer(room(), CODE_HASH, false, 0);
		const left: number[] = [];
		for (let i = 0; i < 3; i++) {
			const check = checkTransfer(r, OTHER_HASH, 10);
			expect(check.ok).toBe(false);
			if (!check.ok) left.push(check.triesLeft);
			r = check.room;
		}
		expect(left).toEqual([2, 1, 0]);
		expect(r.transfer).toBeUndefined();
		expect(checkTransfer(r, CODE_HASH, 10).ok).toBe(false);
	});

	it('refuses even the right code once it has run out', () => {
		const opened = openTransfer(room(), CODE_HASH, false, 0);
		const check = checkTransfer(opened, CODE_HASH, TRANSFER_MS);
		expect(check).toEqual({ ok: false, room: closeTransfer(opened), triesLeft: 0 });
	});

	it('gives each asking device its own four-digit match check', () => {
		const a = 'a1b2c3d4'.padEnd(64, '0');
		const b = 'ffffffff'.padEnd(64, '0');
		expect(transferCheck(a)).toBe(String(0xa1b2c3d4 % 10000).padStart(4, '0'));
		expect(transferCheck(a)).toMatch(/^\d{4}$/);
		expect(transferCheck(b)).not.toBe(transferCheck(a));
		// The same key always gives the same check, so both screens agree.
		expect(transferCheck(a)).toBe(transferCheck(a));
		expect(transferCheck('0'.repeat(64))).toBe('0000');
	});

	it('asks the Storyteller before anyone takes over, with the asker’s name', () => {
		const opened = openTransfer(room(), CODE_HASH, false, 0);
		const asked = askTransfer(opened, 'new-host', '  Pat  ');
		expect(asked.transfer?.asking).toEqual({ keyHash: 'new-host', name: 'Pat' });
		// The Storyteller's device sees the name and the match check, never the key.
		expect(hostView(asked).transfer).toEqual({
			endsAt: TRANSFER_MS,
			tries: 0,
			asking: { name: 'Pat', check: transferCheck('new-host') }
		});
		expect(hostView(askTransfer(opened, 'new-host', 7)).transfer?.asking).toEqual({
			check: transferCheck('new-host')
		});
		// A later ask replaces it; a switch change keeps it.
		expect(askTransfer(asked, 'other', '').transfer?.asking).toEqual({ keyHash: 'other' });
		expect(openTransfer(asked, CODE_HASH, true, 9).transfer?.asking).toEqual(
			asked.transfer?.asking
		);
		// Denied: the transfer stays open, unasked.
		expect(dropAsk(asked).transfer).toEqual(opened.transfer);
		// No transfer, no ask.
		const closed = room();
		expect(askTransfer(closed, 'new-host', 'Pat')).toBe(closed);
	});

	it('tells the device taking over who runs it and how many play', () => {
		expect(transferDetails(openTransfer(room(), CODE_HASH, false, 0))).toEqual({
			storyteller: 'Trevor',
			players: 1
		});
		expect(transferDetails(openTransfer(room(), CODE_HASH, true, 0))).toEqual({
			storyteller: 'Trevor',
			players: 1,
			game: { phase: { kind: 'night', number: 3 } }
		});
	});

	it('hands the room over with its players, leaving the old Storyteller’s things behind', () => {
		const before: RoomState = {
			...openTransfer(room(), CODE_HASH, true, 0),
			grimViewers: ['alex'],
			messages: [{ id: 'm', memberId: 'alex', text: 'psst', at: 1 }]
		} as RoomState;
		const after = completeTransfer(before, 'new-host');
		expect(after.hostKeyHash).toBe('new-host');
		expect(after.members).toEqual(before.members);
		expect(after.gameId).toBe('g1');
		expect(after.public).toEqual(before.public);
		expect(after.transfer).toBeUndefined();
		expect(after.grimViewers).toBeUndefined();
		expect(after.messages).toBeUndefined();
	});

	// Plan F14: the Storyteller hands the room to a friend in it, so no code is typed.
	it('hands a live transfer to one friend’s account, and only that account may take it', () => {
		const opened = openTransfer(room(), CODE_HASH, false, 0);
		const offered = offerTransfer(opened, 'acct-bob', 10);
		expect(offered.transfer?.offeredTo).toBe('acct-bob');
		expect(hostView(offered).transfer?.offered).toBe('acct-bob');
		expect(offeredTransfer(offered, { accountId: 'acct-bob' }, 10)).toBe(true);
		expect(offeredTransfer(offered, { accountId: 'acct-eve' }, 10)).toBe(false);
		// A device signed out is never the friend.
		expect(offeredTransfer(offered, {}, 10)).toBe(false);
		// A later offer replaces the earlier one.
		const other = offerTransfer(offered, 'acct-cat', 20);
		expect(offeredTransfer(other, { accountId: 'acct-bob' }, 20)).toBe(false);
		expect(offeredTransfer(other, { accountId: 'acct-cat' }, 20)).toBe(true);
	});

	// Make Storyteller during a game: someone in the room, signed in or not.
	it('hands a live transfer to one person in the room, whose place says they are the Storyteller', () => {
		const lobby = { place: 'online' as const, storyteller: 'm-old' };
		const opened = openTransfer({ ...room(), lobby }, CODE_HASH, true, 0);
		const [{ memberId }] = opened.members;
		const offered = offerTransferToMember(opened, memberId, 10);
		expect(offeredTransfer(offered, { memberId }, 10)).toBe(true);
		expect(offeredTransfer(offered, { memberId: 'someone-else' }, 10)).toBe(false);
		expect(offeredTransfer(offered, {}, 10)).toBe(false);
		expect(offeredTransfer(offered, { memberId }, TRANSFER_MS)).toBe(false);
		expect(completeTransfer(offered, OTHER_HASH)).toMatchObject({
			hostKeyHash: OTHER_HASH,
			lobby: { place: 'online', storyteller: memberId }
		});
		// Taken with a code instead, the room only knows it isn't the old one.
		expect(completeTransfer(opened, OTHER_HASH).lobby).toEqual({ place: 'online' });
		// Nobody by that id, or no transfer open: nothing is offered.
		expect(offerTransferToMember(opened, 'nobody', 10)).toBe(opened);
		expect(offerTransferToMember(room(), memberId, 10).transfer).toBeUndefined();
	});

	it('keeps the offer through a switch change, and drops it with a new code or the end', () => {
		const offered = offerTransfer(openTransfer(room(), CODE_HASH, false, 0), 'acct-bob', 10);
		expect(openTransfer(offered, CODE_HASH, true, 20).transfer?.offeredTo).toBe('acct-bob');
		expect(openTransfer(offered, OTHER_HASH, true, 20).transfer?.offeredTo).toBeUndefined();
		expect(offeredTransfer(closeTransfer(offered), { accountId: 'acct-bob' }, 20)).toBe(false);
		// It runs out with the transfer, as the code does.
		expect(offeredTransfer(offered, { accountId: 'acct-bob' }, TRANSFER_MS)).toBe(false);
	});

	it('offers nothing without a live transfer or an account', () => {
		const r = room();
		expect(offerTransfer(r, 'acct-bob', 0)).toBe(r);
		const opened = openTransfer(r, CODE_HASH, false, 0);
		expect(offerTransfer(opened, '', 0)).toBe(opened);
		expect(offerTransfer(opened, 42, 0)).toBe(opened);
		expect(offerTransfer(opened, 'acct-bob', TRANSFER_MS)).toBe(opened);
	});
});
