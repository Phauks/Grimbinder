import { describe, expect, it } from 'vitest';
import { goPro, memberId, newKey, openRoom, RoomPhone, signedIn } from './testing/client.ts';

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
		pro.sendRaw(JSON.stringify({ type: 'look' }));
		await free.until(() => !free.last('player-view')?.marks, 'the mark to go');
	});
});
