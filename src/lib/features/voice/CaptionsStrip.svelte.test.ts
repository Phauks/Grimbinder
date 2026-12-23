import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { AGES } from '#lib/core/ages.ts';
import { deviceAge } from '#lib/features/account/device-age.svelte.ts';
import { callSettings } from './call-settings.svelte.ts';
import CaptionsStripTest from './CaptionsStrip.test-support.svelte';
import type { VoiceSocket } from './voice-call.svelte.ts';

type Listener = Parameters<VoiceSocket['listenForVoice']>[0];

/** A room with a call that can make captions, or not; what this device sends is kept. */
function room(available = true) {
	const sent: { type: string; on?: boolean }[] = [];
	let listener: Listener | undefined;
	const socket = {
		listenForVoice(given: Listener) {
			listener = given;
			return () => {};
		},
		send: (message: { type: string }) => sent.push(message)
	} as unknown as VoiceSocket;
	const receive = (message: object) => listener?.receive(message as never);
	const state = { type: 'voice-transcribing', available, kept: false, reading: false, me: false };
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
		},
		say(id: string, speaker: string, text: string) {
			const line = { id, speaker, text, model: 'm', startedAt: 0, endedAt: 1, heardAt: 2 };
			receive({ type: 'voice-transcript', line });
		}
	};
}
const choices = (sent: { type: string }[]) =>
	sent.filter((m) => m.type === 'voice-captions' || m.type === 'voice-transcribe-me');

describe('captions, each person for themselves', () => {
	beforeEach(() => {
		vi.restoreAllMocks();
		vi.spyOn(navigator.mediaDevices, 'getUserMedia').mockRejectedValue(
			new DOMException('Permission denied', 'NotAllowedError')
		);
		callSettings.update({ ready: true, captions: false, captionMe: false, signs: false });
		// Old enough for a call, as said on this device before. Only told so, never stored: files
		// running at once share this browser's storage, and CallSetup's starts with no age said.
		vi.spyOn(deviceAge, 'atLeast').mockImplementation((age) => age <= AGES.call);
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
		const { socket, start, say } = room();
		const screen = render(CaptionsStripTest, { socket });
		start(['ann', 'me', 'gone']);
		const strip = screen.getByTestId('call-captions');
		await expect.element(strip).toHaveTextContent('Captions on for Ann');
		say('1', 'ann', 'I am the Chef.');
		await expect.element(strip).toHaveTextContent('Ann I am the Chef.');
	});

	it('says so when nobody else captions their voice', async () => {
		callSettings.update({ captions: true });
		const { socket, start } = room();
		const screen = render(CaptionsStripTest, { socket });
		start(['me']);
		await expect
			.element(screen.getByTestId('call-captions'))
			.toHaveTextContent('Nobody else captions their voice yet');
	});

	it('keeps to the newest line, unless scrolled back to read', async () => {
		callSettings.update({ captions: true });
		const { socket, start, say } = room();
		const screen = render(CaptionsStripTest, { socket });
		start(['ann']);
		for (let i = 0; i < 12; i++) say(`a${i}`, 'ann', `Line ${i}`);
		await expect.element(screen.getByText('Line 11')).toBeVisible();
		const box = screen.getByRole('log', { name: 'Captions' }).element() as HTMLElement;
		const fromEnd = () => box.scrollHeight - box.scrollTop - box.clientHeight;
		await expect.poll(fromEnd).toBeLessThan(2);
		const height = box.offsetHeight;
		box.scrollTop = 0;
		await new Promise((done) => box.addEventListener('scroll', done, { once: true }));
		say('b', 'ann', 'One more');
		await expect.element(screen.getByText('One more')).toBeInTheDocument();
		expect(box.scrollTop).toBe(0);
		expect(box.offsetHeight).toBe(height);
	});

	it('offers no captions, but I sign, on a server that cannot make them', async () => {
		callSettings.update({ ready: false, captions: true });
		const { sent, socket, start } = room(false);
		const screen = render(CaptionsStripTest, { socket });
		start();
		await expect.element(screen.getByText('I sign')).toBeVisible();
		await expect.element(screen.getByText('Show captions')).not.toBeInTheDocument();
		await expect.element(screen.getByTestId('call-captions')).not.toBeInTheDocument();
		expect(choices(sent)).toEqual([]);
	});
});
