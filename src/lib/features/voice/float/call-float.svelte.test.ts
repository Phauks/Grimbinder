import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { deviceAge } from '#lib/features/account/device-age.svelte.ts';
import CallBesideTest from '../CallBeside.test-support.svelte';
import { callSettings } from '../call-settings.svelte.ts';
import { holdCall, letGoOfCall } from '../held-call.ts';
import type { VoiceCall, VoiceSocket } from '../voice-call.svelte.ts';
import { callFloat } from './call-float.svelte.ts';

type Listener = Parameters<VoiceSocket['listenForVoice']>[0];

/** A room in a call with this device, and what it was told of the faces this device can't see. */
function room() {
	let listener: Listener | undefined;
	const unseen: object[] = [];
	const socket = {
		listenForVoice(given: Listener) {
			listener = given;
			return () => {};
		},
		send: (message: { type: string }) => {
			if (message.type === 'voice-unseen') unseen.push(message);
			return true;
		}
	} as unknown as VoiceSocket;
	const turn = (on: boolean) => {
		const view = { here: 'town', rooms: [], communication: {} };
		const names = { me: 'Me', ann: 'Ann', bob: 'Bob' };
		listener?.receive({ type: 'voice-view', on, you: 'me', view, names } as never);
	};
	return { socket, unseen, turn };
}

/** The tab is in front, or another one is. */
function look(at: 'visible' | 'hidden'): void {
	vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(at);
	document.dispatchEvent(new Event('visibilitychange'));
}

let frame: HTMLIFrameElement;
let call: VoiceCall;

beforeEach(async () => {
	vi.spyOn(deviceAge, 'atLeast').mockReturnValue(true);
	callSettings.update({ view: 'beside', ready: true, floatOnLeave: true });
	await page.viewport(1280, 720);
	// The browser opens its small window only on a real press, so a frame stands in for it here
	// (e2e/call-float.e2e.ts opens the real one).
	frame = document.createElement('iframe');
	document.body.append(frame);
	const opened = frame.contentWindow!;
	vi.spyOn(opened, 'close').mockImplementation(() => {
		opened.dispatchEvent(new Event('pagehide'));
	});
	vi.stubGlobal('documentPictureInPicture', { requestWindow: async () => opened });
	vi.spyOn(callFloat, 'allowed', 'get').mockReturnValue(true);
});
afterEach(() => {
	callFloat.close();
	letGoOfCall(call);
	frame.remove();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

/** This device in the call with Ann and Bob, their cameras on, and the small window open. */
async function floating() {
	const { socket, unseen, turn } = room();
	render(CallBesideTest, { socket, people: { here: ['ann', 'bob'], kind: 'video' } });
	call = holdCall(socket, 'player', 'ABCDEFGHI');
	call.status = 'in';
	turn(true);
	await callFloat.show();
	const faces = () =>
		[...frame.contentDocument!.querySelectorAll('[data-testid="call-face"] .name')].map(
			(name) => name.textContent
		);
	return { unseen, turn, faces };
}

describe('the call in a small window', () => {
	it('shows whoever is talking, with you in the corner', async () => {
		const { faces } = await floating();
		await expect.poll(faces).toEqual(['Ann', 'Me']);
		call.speaking = ['bob'];
		await expect.poll(faces).toEqual(['Bob', 'Me']);
		// Ann joining in doesn't take it from Bob, and he stays once both are quiet.
		call.speaking = ['ann', 'bob'];
		await new Promise((resolve) => setTimeout(resolve, 1000));
		expect(faces()).toEqual(['Bob', 'Me']);
		call.speaking = [];
		await new Promise((resolve) => setTimeout(resolve, 100));
		expect(faces()).toEqual(['Bob', 'Me']);
	});

	it('stays when someone else is heard only for a moment', async () => {
		const { faces } = await floating();
		await expect.poll(faces).toEqual(['Ann', 'Me']);
		call.speaking = ['bob'];
		await new Promise((resolve) => setTimeout(resolve, 300));
		call.speaking = [];
		await new Promise((resolve) => setTimeout(resolve, 900));
		expect(faces()).toEqual(['Ann', 'Me']);
	});

	it('gets only that one camera while another tab is in front, and none once closed', async () => {
		const { unseen, faces } = await floating();
		await expect.poll(faces).toEqual(['Ann', 'Me']);
		look('hidden');
		await expect.poll(() => unseen.at(-1)).toEqual({ type: 'voice-unseen', all: true, but: 'ann' });
		call.speaking = ['bob'];
		await expect.poll(() => unseen.at(-1)).toEqual({ type: 'voice-unseen', all: true, but: 'bob' });
		callFloat.close();
		await expect.poll(() => unseen.at(-1)).toEqual({ type: 'voice-unseen', all: true });
		look('visible');
		await expect.poll(() => unseen.at(-1)).toEqual({ type: 'voice-unseen', speakers: [] });
	});

	it('closes when the call ends', async () => {
		const { turn } = await floating();
		expect(callFloat.open).toBe(true);
		turn(false);
		await expect.poll(() => callFloat.open).toBe(false);
	});

	it('looks like the app: its theme and its styles', async () => {
		await floating();
		const theme = document.documentElement.getAttribute('style');
		expect(frame.contentDocument!.documentElement.getAttribute('style')).toBe(theme);
		document.documentElement.style.setProperty('--changed', '1');
		await expect
			.poll(() => frame.contentDocument!.documentElement.style.getPropertyValue('--changed'))
			.toBe('1');
		document.documentElement.style.removeProperty('--changed');
	});
});
