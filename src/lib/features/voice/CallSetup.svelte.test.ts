import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { callSettings } from './call-settings.svelte.ts';
import CallSetupTest from './CallSetup.test-support.svelte';
import type { MediaKind } from '#lib/core/sync/room-voice.ts';
import type { VoiceSocket } from './voice-call.svelte.ts';

type Listener = Parameters<VoiceSocket['listenForVoice']>[0];

/** A room whose call is on, with no microphone here: what this device sends is kept. */
function room() {
	const sent: { type: string }[] = [];
	let listener: Listener | undefined;
	const socket = {
		listenForVoice(given: Listener) {
			listener = given;
			return () => {};
		},
		send: (message: { type: string }) => sent.push(message)
	} as unknown as VoiceSocket;
	const receive = (message: object) => listener?.receive(message as never);
	return {
		sent,
		socket,
		/** The call is on; a spectator who only listens may send neither. */
		start(cantSend: MediaKind[] = []) {
			receive({ type: 'voice-ice', iceServers: [] });
			receive({
				type: 'voice-view',
				on: true,
				view: { here: 'town', rooms: [], communication: {} },
				names: {},
				cantSend
			});
		}
	};
}
const joins = (sent: { type: string }[]) => sent.filter((m) => m.type === 'voice-join').length;

describe('voice and video set-up', () => {
	beforeEach(() => {
		vi.restoreAllMocks();
		vi.spyOn(navigator.mediaDevices, 'getUserMedia').mockRejectedValue(
			new DOMException('Permission denied', 'NotAllowedError')
		);
	});

	it("opens before this device's first call, and joins once it is closed", async () => {
		callSettings.update({ ready: false });
		const { sent, socket, start } = room();
		const screen = render(CallSetupTest, { socket });
		start();
		await expect.element(screen.getByTestId('call-setup')).toBeVisible();
		expect(navigator.mediaDevices.getUserMedia).not.toHaveBeenCalled();
		expect(joins(sent)).toBe(0);
		await screen.getByRole('button', { name: 'Join the call' }).click();
		await expect.element(screen.getByTestId('call-setup')).not.toBeInTheDocument();
		await expect.poll(() => joins(sent)).toBe(1);
		expect(callSettings.current.ready).toBe(true);
	});

	it('waits for a seat when the game has spectators only listen', async () => {
		callSettings.update({ ready: false });
		const { sent, socket, start } = room();
		const screen = render(CallSetupTest, { socket });
		start(['audio', 'video']);
		await expect.poll(() => joins(sent)).toBe(1);
		await expect.element(screen.getByTestId('call-setup')).not.toBeInTheDocument();
		expect(navigator.mediaDevices.getUserMedia).not.toHaveBeenCalled();
		// Seated: what they may send now is set up first.
		start();
		await expect.element(screen.getByTestId('call-setup')).toBeVisible();
	});

	it('joins unasked after that, and Faces says when the microphone is blocked', async () => {
		callSettings.update({ ready: true });
		const { sent, socket, start } = room();
		const screen = render(CallSetupTest, { socket });
		start();
		await expect.poll(() => joins(sent)).toBe(1);
		await expect.element(screen.getByTestId('call-setup')).not.toBeInTheDocument();
		await screen.getByRole('button', { name: 'Faces, needs attention' }).click();
		await screen.getByRole('button', { name: 'Microphone and camera' }).click();
		await expect
			.element(screen.getByTestId('call-problem'))
			.toHaveTextContent('The microphone is blocked for this site.');
	});
});
