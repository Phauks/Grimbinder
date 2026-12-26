import { expect, it, vi } from 'vitest';
import type { VoiceState } from '../src/lib/core/sync/room-voice.ts';
import { openRoom } from './testing/client.ts';
import { inRoom } from './testing/slow-room.ts';

const table = (code: string) => inRoom(code, (storage) => storage.get<VoiceState>('voice'));

it('ends the call and turns chat on once, as a slow game comes to the room', async () => {
	const { code, host } = await openRoom();
	const publish = (gameId: string, slow: object) =>
		host.send({ type: 'publish', gameId, state: { seats: [], ...slow } });
	host.sendRaw(JSON.stringify({ type: 'voice-on', on: true, kind: 'video' }));
	await vi.waitFor(async () => expect(await table(code)).toBeDefined());
	publish('one', { slow: { days: 2, nights: 1 } });
	await vi.waitFor(async () =>
		expect(await table(code)).toMatchObject({ noVoice: true, noVideo: true })
	);
	expect(await table(code)).not.toHaveProperty('noChat');

	// The Storyteller turns chat off, and it stays so.
	host.sendRaw(JSON.stringify({ type: 'voice-on', on: false, kind: 'chat' }));
	await vi.waitFor(async () => expect(await table(code)).toBeUndefined());
	publish('one', { slow: { days: 3, nights: 1 } });
	await host.until(() => host.last('host-view'), 'the table');
	expect(await table(code)).toBeUndefined();
});
