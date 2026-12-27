import { describe, expect, it } from 'vitest';
import type { TableMarks } from '../src/lib/core/sync/room-marks.ts';
import { userStub } from './account/objects.ts';
import {
	goPro,
	memberId,
	newKey,
	openRoom,
	RoomPhone,
	signedIn,
	testEnv
} from './testing/client.ts';

/** A player's device in `code`, named and asking for its mark to be shown. */
async function asking(code: string, member?: Awaited<ReturnType<typeof signedIn>>) {
	const phone = await RoomPhone.connect(code, 'player', newKey(), member);
	await phone.until(() => phone.last('player-view'), 'joining');
	phone.sendRaw(JSON.stringify({ type: 'request', name: 'Someone' }));
	phone.sendRaw(JSON.stringify({ type: 'look', showMark: true, mark: 'supporter' }));
	return phone;
}

describe('the Supporter and Pro marks of a live room', () => {
	it('say what the account has, and nothing for a device that only claims it', async () => {
		const { code, host } = await openRoom();
		const member = await signedIn('mark-pro@example.com');
		await goPro(member);
		const pro = await asking(code, member);
		const free = await asking(code, await signedIn('mark-free@example.com'));
		const guest = await asking(code);
		const seats = [1, 2, 3].map((seatNumber) => ({
			seatId: `s${seatNumber}`,
			seatNumber,
			dead: false
		}));
		host.sendRaw(JSON.stringify({ type: 'publish', gameId: 'game', state: { seats } }));
		for (const [i, phone] of [pro, free, guest].entries())
			host.sendRaw(
				JSON.stringify({ type: 'seat', memberId: await memberId(phone.key), seatId: `s${i + 1}` })
			);
		for (const phone of [pro, free, guest]) {
			await phone.until(() => phone.last('player-view')?.marks, 'a mark');
			expect(phone.last('player-view')?.marks).toEqual({ seats: { s1: 'pro' } });
		}
		// A word a code gave the account, and not one it only claims.
		await userStub(testEnv, member.id).promo({
			id: 'code',
			at: Date.now(),
			mark: { word: 'Founder', length: null }
		});
		free.sendRaw(JSON.stringify({ type: 'look', showMark: 'Founder' }));
		pro.sendRaw(JSON.stringify({ type: 'look', showMark: 'Founder' }));
		await guest.until(
			() => (guest.last('player-view')?.marks as TableMarks | undefined)?.seats.s1 !== 'pro',
			'the word'
		);
		expect(guest.last('player-view')?.marks).toEqual({ seats: { s1: 'word:Founder' } });
		pro.sendRaw(JSON.stringify({ type: 'look' }));
		await free.until(() => !free.last('player-view')?.marks, 'the mark to go');
	});
});
