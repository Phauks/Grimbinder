import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { deviceAge } from '#lib/features/account/device-age.svelte.ts';
import { callSettings } from './call-settings.svelte.ts';
import { captionsModel } from './captions/captions-model.svelte.ts';
import { FakeListener } from './captions/fake-listener.test-support.ts';
import CaptionsStripTest from './CaptionsStrip.test-support.svelte';
import type { VoiceSocket } from './voice-call.svelte.ts';

vi.mock('./call-media.ts', async (original) => ({
	...(await original<typeof import('./call-media.ts')>()),
	// There is no way out of here to look for.
	gathered: () => Promise.resolve()
}));
vi.mock('./captions/voice-listener.ts', () => ({ VoiceListener: FakeListener }));

type Listener = Parameters<VoiceSocket['listenForVoice']>[0];

/** A room with a call; what this device sends is kept. */
function room() {
	const sent: { type: string; on?: boolean }[] = [];
	let listener: Listener | undefined;
	const socket = {
		listenForVoice(given: Listener) {
			listener = given;
			return () => {};
		},
		send(message: { type: string }) {
			sent.push(message);
			// Nobody to send sound to: joining is the room's word alone.
			if (message.type === 'voice-join') receive({ type: 'voice-joined' });
		}
	} as unknown as VoiceSocket;
	const receive = (message: object) => listener?.receive(message as never);
	const state = { type: 'voice-transcribing', kept: false, me: false };
	return {
		sent,
		socket,
		receive,
		start(speakers: string[] = []) {
			receive({ type: 'voice-ice', iceServers: [] });
			receive({
				type: 'voice-view',
				on: true,
				you: 'me',
				view: { here: 'town', rooms: [], communication: {} },
				names: { me: 'Dana', ann: 'Ann', bob: 'Bob' }
			});
			receive({ ...state, speakers });
		}
	};
}
const choices = (sent: { type: string }[]) => sent.filter((m) => m.type === 'voice-transcribe-me');
const listening = () => expect.poll(() => !!FakeListener.now).toBe(true);
const say = (speaker: string, text?: string) => FakeListener.now!.say(speaker, text);

describe('captions, each person for themselves', () => {
	beforeEach(() => {
		vi.restoreAllMocks();
		vi.spyOn(navigator.mediaDevices, 'getUserMedia').mockRejectedValue(
			new DOMException('Permission denied', 'NotAllowedError')
		);
		// The Transcript too: another test file may have left it on, and it listens as captions do.
		callSettings.update({
			ready: true,
			captions: false,
			transcript: false,
			captionMe: false,
			signs: false
		});
		// Old enough for a call. Never said for real: the browser keeps it for every test file, so
		// it would answer the question CallSetup's test asks.
		vi.spyOn(deviceAge, 'atLeast').mockReturnValue(true);
		vi.spyOn(captionsModel, 'look').mockResolvedValue();
		captionsModel.state = 'ready';
	});

	it('shows no strip, and tells the room nothing, until this device turns them on', async () => {
		const { sent, socket, start } = room();
		const screen = render(CaptionsStripTest, { socket });
		start(['ann']);
		await expect.poll(() => sent.some((m) => m.type === 'voice-join')).toBe(true);
		await expect.element(screen.getByTestId('call-captions')).not.toBeInTheDocument();
		expect(choices(sent)).toEqual([]);
	});

	it('says whose voices are captioned, then shows what they say by name', async () => {
		callSettings.update({ captions: true });
		const { socket, start } = room();
		const screen = render(CaptionsStripTest, { socket });
		start(['ann', 'me', 'gone']);
		const strip = screen.getByTestId('call-captions');
		await expect.element(strip).toHaveTextContent('Captions on for Ann');
		await listening();
		expect(FakeListener.now!.spelled).toEqual(['Dana', 'Ann', 'Bob']);
		say('ann', 'I am the Card Counter.');
		await expect.element(strip).toHaveTextContent('Ann I am the Card Counter.');
	});

	it('never shows what someone who did not agree says, and says when a line was missed', async () => {
		callSettings.update({ captions: true });
		const { socket, start } = room();
		const screen = render(CaptionsStripTest, { socket });
		start(['ann']);
		await listening();
		say('bob', 'Not for you.');
		say('ann');
		const strip = screen.getByTestId('call-captions');
		await expect.element(strip).toHaveTextContent('Ann (missed, because this device is too slow)');
		await expect.element(strip).not.toHaveTextContent('Not for you.');
	});

	it('offers the download in the strip first, and listens only once it is here', async () => {
		captionsModel.state = 'missing';
		const download = vi.spyOn(captionsModel, 'download').mockImplementation(async () => {
			captionsModel.state = 'ready';
			return true;
		});
		callSettings.update({ captions: true });
		const { socket, start } = room();
		const screen = render(CaptionsStripTest, { socket });
		start(['ann']);
		const strip = screen.getByTestId('call-captions');
		await expect.element(strip).toHaveTextContent('24 MB, once');
		expect(FakeListener.now).toBeUndefined();
		const height = strip.element().clientHeight;
		await strip.getByRole('button', { name: 'Download what captions need' }).click();
		await expect.poll(() => download.mock.calls.length).toBe(1);
		await expect.element(strip).toHaveTextContent('Captions on for Ann');
		expect(strip.element().clientHeight).toBe(height);
		await listening();
	});

	it('stops listening when the captions are turned off', async () => {
		callSettings.update({ captions: true });
		const { socket, start } = room();
		render(CaptionsStripTest, { socket });
		start(['ann']);
		await listening();
		callSettings.update({ captions: false });
		await expect.poll(() => FakeListener.now).toBeUndefined();
	});

	it('says so when nobody else captions their voice', async () => {
		callSettings.update({ captions: true });
		const { socket, start } = room();
		const screen = render(CaptionsStripTest, { socket });
		start(['me']);
		await expect
			.element(screen.getByTestId('call-captions'))
			.toHaveTextContent('Nobody else has captions on for their voice');
	});

	it('keeps to the newest line, unless scrolled back to read', async () => {
		callSettings.update({ captions: true });
		const { socket, start } = room();
		const screen = render(CaptionsStripTest, { socket });
		start(['ann']);
		await listening();
		for (let i = 0; i < 12; i++) say('ann', `Line ${i}`);
		await expect.element(screen.getByText('Line 11')).toBeVisible();
		const box = screen.getByRole('log', { name: 'Captions' }).element() as HTMLElement;
		const fromEnd = () => box.scrollHeight - box.scrollTop - box.clientHeight;
		await expect.poll(fromEnd).toBeLessThan(2);
		const height = box.offsetHeight;
		box.scrollTop = 0;
		await new Promise((done) => box.addEventListener('scroll', done, { once: true }));
		say('ann', 'One more');
		await expect.element(screen.getByText('One more')).toBeInTheDocument();
		expect(box.scrollTop).toBe(0);
		expect(box.offsetHeight).toBe(height);
	});
});
