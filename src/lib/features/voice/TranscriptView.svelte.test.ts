import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { account } from '#lib/features/account/account.svelte.ts';
import { deviceAge } from '#lib/features/account/device-age.svelte.ts';
import { callSettings } from './call-settings.svelte.ts';
import { captionsModel } from './captions/captions-model.svelte.ts';
import { FakeListener } from './captions/fake-listener.test-support.ts';
import { MODEL } from './captions/model-files.ts';
import type { TableNow } from './game-call.svelte.ts';
import { heardLines } from './heard-lines.svelte.ts';
import TranscriptViewTest from './TranscriptView.test-support.svelte';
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
	const speakers = ['ann', 'bob'];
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
			// The room takes this person's own choice and tells everyone.
			const { type, on } = message as { type: string; on?: boolean };
			if (type === 'voice-transcribe-me' && on)
				receive({
					type: 'voice-transcribing',
					kept: false,
					me: true,
					speakers: [...speakers, 'me']
				});
		}
	} as unknown as VoiceSocket;
	const receive = (message: object) => listener?.receive(message as never);
	const view = (more: object = {}) =>
		receive({
			type: 'voice-view',
			on: true,
			you: 'me',
			view: { here: 'town', rooms: [], communication: {}, ...more },
			names: { me: 'Dana', ann: 'Ann', bob: 'Bob' }
		});
	return {
		sent,
		socket,
		view,
		start() {
			receive({ type: 'voice-ice', iceServers: [] });
			view();
			receive({ type: 'voice-transcribing', kept: false, me: false, speakers });
		}
	};
}
/** A line this device writes down, once it listens. */
async function say(speaker: string, text: string) {
	await expect.poll(() => !!FakeListener.now).toBe(true);
	FakeListener.now!.say(speaker, text);
}
const day = (number: number): TableNow => ({ game: 'g1', phase: { kind: 'day', number } });
const list = () => page.getByRole('log', { name: 'Transcript' });
const talking = () => page.getByTestId('talking');

/** The window with every caption choice, opened from the Transcript. */
async function settings() {
	await page.getByRole('button', { name: 'Caption settings' }).click();
	return page.getByTestId('caption-settings');
}

/** The view, in a room whose first line has come. */
async function opened(now = day(1)) {
	const at = room();
	const table = $state({ now });
	const screen = await render(TranscriptViewTest, { socket: at.socket, table });
	at.start();
	if (callSettings.current.transcript) await say('ann', 'I am the Card Counter.');
	return { ...at, screen, table };
}

describe('the Transcript', () => {
	beforeEach(() => {
		vi.restoreAllMocks();
		vi.spyOn(navigator.mediaDevices, 'getUserMedia').mockRejectedValue(
			new DOMException('Permission denied', 'NotAllowedError')
		);
		// Never said for real: the browser keeps it for every test file (CaptionsStrip's test).
		vi.spyOn(deviceAge, 'atLeast').mockReturnValue(true);
		callSettings.update({ ready: true, captions: false, transcript: true, captionMe: false });
		heardLines.leave('ABCDEFGHI');
		vi.spyOn(captionsModel, 'look').mockResolvedValue();
		captionsModel.state = 'ready';
	});

	it('is off until its own switch is on, which writes lines but shows no captions', async () => {
		callSettings.update({ transcript: false });
		await opened();
		await expect.element(list()).toHaveTextContent('Transcript is off');
		expect(FakeListener.now).toBeUndefined();
		await (await settings()).getByText('Writes down what you hear and say').click();
		await userEvent.keyboard('{Escape}');
		expect(callSettings.current).toMatchObject({ transcript: true, captions: false });
		await say('ann', 'I am the Card Counter, still.');
		await expect.element(list()).toHaveTextContent('I am the Card Counter, still.');
		await expect.element(page.getByTestId('call-captions')).not.toBeInTheDocument();
	});

	it('lists lines by night and day, under who said them, and marks a private talk', async () => {
		const { view, table } = await opened({ game: 'g1', phase: { kind: 'night', number: 1 } });
		await expect.element(list()).toHaveTextContent('I am the Card Counter.');
		table.now = day(1);
		view({ called: true });
		await expect.element(page.getByTestId('transcript')).toBeVisible();
		await new Promise((done) => setTimeout(done, 5));
		await say('bob', 'Only you should know this.');
		await expect.element(page.getByRole('heading', { name: /^Night 1/ })).toBeVisible();
		await expect.element(page.getByRole('heading', { name: /^Day 1/ })).toBeVisible();
		const items = list().getByRole('listitem');
		await expect.element(items.nth(0)).not.toHaveTextContent('Private talk');
		await expect
			.element(items.nth(1))
			.toHaveTextContent(/Bob\s*Private talk.*Only you should know/s);
	});

	it('says which speech model writes the lines, before the first one too', async () => {
		callSettings.update({ transcript: false });
		await opened();
		await expect
			.element(await settings())
			.toHaveTextContent(`Captions are written by ${MODEL.name}, version ${MODEL.version}.`);
	});

	it('has your own words without Caption my voice, which only lets others have them', async () => {
		await opened();
		// The room's speakers are Ann and Bob: this device's owner never turned it on.
		await say('me', 'I got a one.');
		await expect.element(list()).toHaveTextContent('I got a one.');
	});

	it('lists who is captioned by name, with this person’s own switch', async () => {
		await opened();
		const who = await settings();
		await expect.element(who).toHaveTextContent(/Captioned · 2\s*Ann\s*Bob/);
		await expect.element(who).toHaveTextContent(/Not captioned · 1\s*Dana/);
		await who.getByText('Caption my voice').click();
		// Their own switch moves the count and their name, and neither reading switch.
		await expect.element(who).toHaveTextContent(/Captioned · 3\s*Dana\s*Ann\s*Bob/);
		await expect.element(who).toHaveTextContent(/Not captioned · 0\s*Nobody/);
		expect(callSettings.current).toMatchObject({ captions: false, captionMe: true });
	});

	it('shows who is talking until their words come, of those it may write', async () => {
		callSettings.update({ captions: true });
		await opened();
		FakeListener.now!.talking(['bob', 'me', 'stranger']);
		const strip = page.getByTestId('call-captions');
		await expect.element(strip).toHaveTextContent(/Bob\s.*Dana/);
		await expect.poll(() => talking().elements().length).toBe(4);
		await expect.element(strip).not.toHaveTextContent('stranger');
		FakeListener.now!.talking([]);
		await say('bob', 'I nominate Ann.');
		await expect.element(list()).toHaveTextContent('I nominate Ann.');
		await expect.poll(() => talking().elements().length).toBe(0);
	});

	it('finds lines by a name or a word', async () => {
		await opened();
		await say('bob', 'I nominate Ann.');
		const search = page.getByRole('searchbox', { name: 'Search names and words' });
		await search.fill('cardcounter');
		await expect.element(list()).not.toHaveTextContent('I nominate');
		await search.fill('ann');
		await expect.element(list().getByRole('listitem').nth(1)).toBeVisible();
	});

	it('goes when a new game starts, as the captions do, but not with a new day', async () => {
		callSettings.update({ captions: true });
		const { table } = await opened();
		const strip = page.getByTestId('call-captions');
		await expect.element(list()).toHaveTextContent('I am the Card Counter.');
		await expect.element(strip).toHaveTextContent('I am the Card Counter.');
		table.now = day(2);
		await expect.element(page.getByRole('heading', { name: /^Day 1/ })).toBeVisible();
		await expect.element(strip).toHaveTextContent('I am the Card Counter.');
		table.now = { game: 'g2' };
		await expect.element(list()).toHaveTextContent('No captions');
		await expect.element(strip).not.toHaveTextContent('I am the Card Counter.');
	});

	it('stays from one game screen to the next, and goes on leaving the room', async () => {
		const { screen } = await opened();
		await expect.element(list()).toHaveTextContent('I am the Card Counter.');
		await screen.unmount();
		const next = room();
		await render(TranscriptViewTest, { socket: next.socket, table: { now: day(1) } });
		next.start();
		await expect.element(list()).toHaveTextContent('I am the Card Counter.');
		heardLines.leave('ANOTHERONE');
		await expect.element(list()).toHaveTextContent('I am the Card Counter.');
		heardLines.leave('ABCDEFGHI');
		await expect.element(list()).toHaveTextContent('No captions');
		// A line on its way as they left is not kept either.
		await say('ann', 'Too late.');
		expect(heardLines.lines).toEqual([]);
	});

	it('goes in another room', async () => {
		const { screen } = await opened();
		await expect.element(list()).toHaveTextContent('I am the Card Counter.');
		await screen.rerender({ code: 'ANOTHERONE' });
		await expect.poll(() => heardLines.lines.length).toBe(0);
	});

	it('goes when someone signs in or out', async () => {
		await opened();
		await expect.element(list()).toHaveTextContent('I am the Card Counter.');
		const user = { id: 'u1', email: 'a@example.com', username: 'a' };
		account.signedIn({ user, delivery: 'email' } as unknown as Parameters<
			typeof account.signedIn
		>[0]);
		await expect.element(list()).toHaveTextContent('No captions');
		account.changed({ user: null, delivery: 'unavailable' });
	});
});
