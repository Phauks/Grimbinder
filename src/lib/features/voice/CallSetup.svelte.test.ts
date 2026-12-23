import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { AGES } from '#lib/core/ages.ts';
import { account } from '#lib/features/account/account.svelte.ts';
import { deviceAge } from '#lib/features/account/device-age.svelte.ts';
import { callSettings } from './call-settings.svelte.ts';
import CallSetupTest from './CallSetup.test-support.svelte';
import type { MediaKind } from '#lib/core/sync/room-voice.ts';
import type { VoiceSocket } from './voice-call.svelte.ts';

// Another test file may have said an age in this same browser; here nobody has yet. Before the
// imports, because the stored age is read once, as its module loads.
vi.hoisted(() => localStorage.removeItem('grim-games:age-said:v1'));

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
		vi.spyOn(account, 'status', 'get').mockReturnValue('signed-out');
	});

	// First, while nobody has said an age on this device; the tests after it have.
	it('asks someone with no account their age, and stays out of the call without it', async () => {
		callSettings.update({ ready: true });
		const { sent, socket, start } = room();
		const screen = render(CallSetupTest, { socket });
		start();
		const setup = screen.getByTestId('call-setup');
		await expect.element(setup).toBeVisible();
		const join = screen.getByRole('button', { name: 'Join the call' });
		await expect.element(join).toBeDisabled();
		await screen.getByText('I am 13 or over').click();
		await expect.element(join).toBeEnabled();
		expect(joins(sent)).toBe(0);
		await join.click();
		await expect.element(setup).not.toBeInTheDocument();
		await expect.poll(() => joins(sent)).toBe(1);
		expect(deviceAge.atLeast(AGES.call)).toBe(true);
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

	it('joins unasked after that, and the Call view says when the microphone is blocked', async () => {
		callSettings.update({ ready: true });
		const { sent, socket, start } = room();
		const screen = render(CallSetupTest, { socket });
		start();
		await expect.poll(() => joins(sent)).toBe(1);
		await expect.element(screen.getByTestId('call-setup')).not.toBeInTheDocument();
		await screen.getByRole('button', { name: 'Microphone and camera, needs attention' }).click();
		await expect
			.element(screen.getByTestId('call-problem'))
			.toHaveTextContent('The microphone is blocked for this site.');
	});
});
