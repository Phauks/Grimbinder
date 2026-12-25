import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ModerationClientMessage } from '#lib/core/sync/room-voice-moderation.ts';
import type { VoiceClientMessage } from '#lib/core/sync/room-voice-protocol.ts';
import { CallScreen } from './call-screen.svelte.ts';

let sent: (VoiceClientMessage | ModerationClientMessage)[];
let unseen: boolean[];
let sender: { replaceTrack: ReturnType<typeof vi.fn> };
let screen: CallScreen;
let track: MediaStreamTrack;
/** What the browser's picker was asked for. */
let asked: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
	sent = [];
	unseen = [];
	sender = { replaceTrack: vi.fn(async () => {}) };
	screen = new CallScreen({
		send: (message) => sent.push(message),
		unseen: { screenAway: (away) => unseen.push(away) }
	});
	screen.sender = sender as unknown as RTCRtpSender;
	asked = vi.spyOn(navigator.mediaDevices, 'getDisplayMedia').mockImplementation(async () => {
		const canvas = document.createElement('canvas');
		canvas.getContext('2d')?.fillRect(0, 0, 10, 10);
		const stream = canvas.captureStream(5);
		[track] = stream.getVideoTracks();
		return stream;
	});
	screen.told({ screens: true, mayShare: true, you: 'me' });
});
afterEach(() => vi.restoreAllMocks());

const shareIt = async () => {
	await screen.share();
	screen.told({ screens: true, mayShare: true, you: 'me', screen: 'me' });
};

describe('sharing this device’s screen', () => {
	it('sends the chosen screen, with no sound and never this tab', async () => {
		await shareIt();
		expect(asked).toHaveBeenCalledWith(
			expect.objectContaining({ audio: false, selfBrowserSurface: 'exclude' })
		);
		expect(sender.replaceTrack).toHaveBeenLastCalledWith(track);
		expect(sent).toEqual([{ type: 'voice-screen', on: true }]);
		expect(screen.shown).toBe(true);

		screen.stop();
		expect(track.readyState).toBe('ended');
		expect(sender.replaceTrack).toHaveBeenLastCalledWith(null);
		expect(sent.at(-1)).toEqual({ type: 'voice-screen', on: false });
	});

	it('shares nothing when none is chosen, or when it may not any more', async () => {
		asked.mockRejectedValueOnce(new DOMException('', 'NotAllowedError'));
		await screen.share();
		expect(screen.own).toBeUndefined();

		// Night fell while the picker was open.
		const sharing = screen.share();
		screen.told({ screens: true, you: 'me' });
		await sharing;
		expect(track.readyState).toBe('ended');
		expect(sent).toEqual([]);
	});

	it('ends when night falls, whoever runs the room stops it, or the browser’s own button does', async () => {
		await shareIt();
		screen.told({ screens: true, you: 'me' });
		expect(track.readyState).toBe('ended');
		expect(screen.own).toBeUndefined();

		screen.told({ screens: true, mayShare: true, you: 'me' });
		await shareIt();
		track.dispatchEvent(new Event('ended'));
		expect(screen.own).toBeUndefined();
	});

	it('ends with the connection, also when the call comes back by itself', async () => {
		await shareIt();
		screen.dropped();
		expect(track.readyState).toBe('ended');
		expect(screen.own).toBeUndefined();
	});

	it('ends when the room refuses it', async () => {
		await screen.share();
		screen.refused();
		expect(track.readyState).toBe('ended');
	});
});

describe('someone else’s screen', () => {
	it('is put away for the board on this device, and comes back with the next one', () => {
		screen.told({ screens: true, mayShare: true, you: 'me', screen: 'ann' });
		expect(screen.shown).toBe(true);
		screen.leave(true);
		expect(screen.shown).toBe(false);
		expect(unseen).toEqual([true]);
		screen.told({ screens: true, mayShare: true, you: 'me', screen: 'bob' });
		expect(screen.shown).toBe(true);
		expect(unseen).toEqual([true, false]);
	});

	it('is reported once, and the next one can be reported again', () => {
		const told = (who?: string) => screen.told({ screens: true, you: 'me', screen: who });
		told('ann');
		screen.report();
		screen.report();
		expect(sent).toEqual([{ type: 'voice-camera-report', member: 'ann', screen: true }]);
		expect(screen.reported).toBe(true);
		told();
		told('ann');
		expect(screen.reported).toBe(false);
	});

	it('is stopped only by the device that runs the room', () => {
		screen.told({ screens: true, you: 'me', screen: 'ann' });
		expect(screen.runs).toBe(false);
		const control = vi.fn();
		const host = new CallScreen({
			send: () => {},
			control,
			unseen: { screenAway: () => {} }
		});
		host.told({ screens: true, you: 'storyteller', screen: 'ann' });
		host.stopTheirs();
		expect(control).toHaveBeenCalledWith({ type: 'voice-screen', on: false, member: 'ann' });
	});
});
