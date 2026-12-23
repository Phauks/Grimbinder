import { describe, expect, it } from 'vitest';
import { MessageLimit } from './message-limit.ts';
import { openRoom, RoomPhone } from './testing/client.ts';

const socket = () => new WebSocketPair()[0];

describe('MessageLimit', () => {
	it('takes a burst, then as many as come back each second, for each device apart', () => {
		const limit = new MessageLimit();
		const [one, other] = [socket(), socket()];
		const sent = (ws: WebSocket, tries: number, now: number) =>
			Array.from({ length: tries }, () => limit.allows(ws, now)).filter(Boolean).length;
		expect(sent(one, 400, 0)).toBe(300);
		expect(sent(other, 10, 0)).toBe(10);
		expect(sent(one, 400, 1000)).toBe(30);
		expect(sent(one, 400, 61_000)).toBe(300);
	});

	it('closes the line of a device that floods the room, and leaves the others theirs', async () => {
		const { code, host } = await openRoom();
		const phone = await RoomPhone.connect(code, 'player');
		await phone.until(() => phone.last('player-view'), 'joining');
		// Not one the room knows: it counts too, and takes no time to answer.
		for (let i = 0; i < 400; i++) phone.sendRaw('{"type":"nothing"}');
		await phone.until(() => phone.closed, 'being closed');
		expect(host.closed).toBeUndefined();
	});
});
