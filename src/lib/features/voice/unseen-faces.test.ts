import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { VoiceClientMessage } from '#lib/core/sync/room-voice-protocol.ts';
import { UnseenFaces } from './unseen-faces.ts';

let told: VoiceClientMessage[];
let faces: UnseenFaces;

beforeEach(() => {
	vi.useFakeTimers();
	told = [];
	faces = new UnseenFaces(
		(message) => told.push(message),
		() => true,
		true
	);
});
afterEach(() => vi.useRealTimers());

function last(): VoiceClientMessage | undefined {
	vi.runAllTimers();
	return told.at(-1);
}

describe('faces a slow connection goes without', () => {
	it('is every face, but not the shared screen, until it keeps up again', () => {
		faces.slow(true);
		expect(last()).toEqual({ type: 'voice-unseen', speakers: [], faces: true });
		faces.screenAway(true);
		expect(last()).toEqual({ type: 'voice-unseen', speakers: [], faces: true, screen: true });
		faces.screenAway(false);
		faces.slow(false);
		expect(last()).toEqual({ type: 'voice-unseen', speakers: [] });
	});

	it('is the small call window’s face too, while the app is away', () => {
		faces.floating('ann', false);
		faces.away(true);
		expect(last()).toEqual({ type: 'voice-unseen', all: true, but: 'ann' });
		faces.slow(true);
		expect(last()).toEqual({ type: 'voice-unseen', all: true });
	});
});

describe('another page open while the call goes on', () => {
	it('needs no camera and no shared screen until its own screen is back', () => {
		faces.elsewhere(true);
		expect(last()).toEqual({ type: 'voice-unseen', all: true });
		faces.elsewhere(false);
		expect(last()).toEqual({ type: 'voice-unseen', speakers: [] });
	});
});
