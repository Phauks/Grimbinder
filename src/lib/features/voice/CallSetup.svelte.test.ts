import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { AGES } from '#lib/core/ages.ts';
import { account } from '#lib/features/account/account.svelte.ts';
import { deviceAge } from '#lib/features/account/device-age.svelte.ts';
import { callSettings } from './call-settings.svelte.ts';
import CallSetupTest from './CallSetup.test-support.svelte';
import type { MediaKind } from '#lib/core/sync/room-voice.ts';
import type { VoiceSocket } from './voice-call.svelte.ts';

vi.mock('./call-media.ts', async (original) => ({
	...(await original<typeof import('./call-media.ts')>()),
	// There is no way out of here to look for.
	gathered: () => Promise.resolve()
}));
// Another test's age or closed set-up may still be stored in this browser (CaptionsStrip); both are read on import.
vi.hoisted(() => {
	localStorage.removeItem('grim-games:age-said:v1');
	localStorage.removeItem('grim-games:call-setup-closed:v1');
});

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
		receive,
		/** The call is on; a spectator who only listens may send neither. */
		start(cantSend: MediaKind[] = [], off: object = {}) {
			receive({ type: 'voice-ice', iceServers: [] });
			receive({
				type: 'voice-view',
				on: true,
				view: { here: 'town', rooms: [], communication: {} },
				names: {},
				cantSend,
				...off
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

	// First, while nobody has said an age on this device; the tests after these two have.
	it('stays closed in this room once closed unanswered, until it is opened', async () => {
		callSettings.update({ ready: false });
		const { sent, socket, start, receive } = room();
		const screen = render(CallSetupTest, { socket, code: 'CLOSEDROOM' });
		start();
		const setup = screen.getByTestId('call-setup');
		await expect.element(setup).toBeVisible();
		await screen.getByRole('button', { name: 'Close' }).click();
		await expect.element(setup).not.toBeInTheDocument();
		// What the room says of the call all the time, and a choice made on this device.
		receive({ type: 'voice-moderation', view: { heard: [] } });
		callSettings.update({ view: 'beside' });
		await screen.unmount();
		// The next screen of the same room.
		const next = room();
		const after = render(CallSetupTest, { socket: next.socket, code: 'CLOSEDROOM' });
		next.start();
		await expect.element(after.getByTestId('call-camera')).toBeEnabled();
		await new Promise((done) => setTimeout(done, 300));
		await expect.element(after.getByTestId('call-setup')).not.toBeInTheDocument();
		// Not in the call, so the microphone shows off, and pressing it is a way in.
		const mic = after.getByTestId('call-mic');
		await expect.element(mic).toHaveAccessibleName('Turn microphone on');
		// This bare page has no layout, so the icons lie over each other.
		(mic.element() as HTMLElement).click();
		await expect.element(after.getByTestId('call-setup')).toBeVisible();
		expect(joins([...sent, ...next.sent])).toBe(0);
		await after.unmount();
		// Another room asks for itself.
		const other = room();
		const there = render(CallSetupTest, { socket: other.socket, code: 'OTHERROOM' });
		other.start();
		await expect.element(there.getByTestId('call-setup')).toBeVisible();
	});

	it('asks someone with no account their age, and stays out of the call without it', async () => {
		callSettings.update({ ready: true });
		const { sent, socket, start } = room();
		const screen = render(CallSetupTest, { socket });
		start();
		const setup = screen.getByTestId('call-setup');
		await expect.element(setup).toBeVisible();
		const join = screen.getByRole('button', { name: 'Join the call' });
		await expect.element(join).toBeDisabled();
		await screen.getByText('I’m 13 or over').click();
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

	// Trevor, 2026-12-28: "Don't show the icons for video if video is off, same for voice".
	it('has a button only for what the room has on', async () => {
		callSettings.update({ ready: true });
		const { socket, start } = room();
		const screen = render(CallSetupTest, { socket });
		const buttons = () =>
			['call-mic', 'call-camera', 'call-react'].filter((id) => screen.getByTestId(id).query());
		start();
		await expect.poll(buttons).toEqual(['call-mic', 'call-camera', 'call-react']);
		start([], { noVideo: true });
		await expect.poll(buttons).toEqual(['call-mic', 'call-react']);
		start([], { noVoice: true, noReactions: true });
		await expect.poll(buttons).toEqual(['call-camera']);
		// A spectator who only listens still sees what the room has, disabled.
		start(['audio', 'video']);
		await expect.poll(buttons).toEqual(['call-mic', 'call-camera', 'call-react']);
		await expect.element(screen.getByTestId('call-camera')).toBeDisabled();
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
