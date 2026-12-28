import { addGameFiles } from './game-files.ts';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { joinCall, toRoomCall } from './call-service.ts';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { chooseScript, createGame, toBoard } from './new-game.ts';
import { takeFirstSeat } from './player-name.ts';
import { closePane, openPane } from './players.ts';
import { openTab } from './tabs.ts';

// Captions in a game's call, and I sign (Trevor, 2026-12-22: "enabled per user"): each person
// turns them on for themselves, and reads them in a strip at the foot of the game screen. The
// reader's own device writes them (Trevor, 2026-12-23: "24 MB model, no server"), after a
// download these tests really make. This server has no Realtime SFU, so its messages say it has
// one. What the model writes is tested once, on a recorded voice; the other tests say the lines,
// as what becomes of one is tested in core/transcribe and features/voice.

type Message = Record<string, unknown> & { type?: string };

/** Stands in for the worker that runs the model: it writes the lines a test says. */
const SAYS_LINES = `new BroadcastChannel('lines').onmessage = ({ data }) =>
	postMessage({ type: 'text', ...data });`;

/** Makes the room tell `page` that it has a call, which it can join; the answer says a line on it. */
async function withCaptions(page: Page) {
	let toPage: ((message: string) => void) | undefined;
	let names: Record<string, string> = {};
	const idOf = (name: string) => Object.keys(names).find((id) => names[id] === name)!;
	await page.routeWebSocket(/\/api\/room\//, (ws) => {
		const server = ws.connectToServer();
		// Told once: told again, a device in the call joins it afresh.
		let told = false;
		toPage = (message) => ws.send(message);
		ws.onMessage((raw) => {
			const { type } = JSON.parse(String(raw)) as Message;
			if (type === 'voice-join') ws.send(JSON.stringify({ type: 'voice-joined' }));
			else server.send(raw);
		});
		server.onMessage((raw) => {
			const message = JSON.parse(String(raw)) as Message;
			if (message.type === 'voice-view' && message.names)
				names = message.names as Record<string, string>;
			if (message.type === 'voice-unavailable') {
				if (!told) ws.send(JSON.stringify({ type: 'voice-ice', iceServers: [] }));
				told = true;
			} else if (message.type !== 'voice-error') ws.send(raw);
		});
	});
	let worker = 0;
	await page.route(/captions-model\.worker/, async (route) => {
		await route.fulfill({ contentType: 'text/javascript', body: SAYS_LINES });
		worker++;
	});
	return {
		agreed: (...who: string[]) =>
			toPage!(
				JSON.stringify({
					type: 'voice-transcribing',
					kept: false,
					me: false,
					speakers: who.map(idOf)
				})
			),
		/** This device writes down what `who` said, once it listens. */
		say: async (who: string, text: string) => {
			await expect.poll(() => worker).toBeGreaterThan(0);
			await page.evaluate((line) => new BroadcastChannel('lines').postMessage(line), {
				said: { id: randomUUID(), speaker: idOf(who), startedAt: 0, endedAt: 0 },
				text
			});
		}
	};
}

/** The window with every caption choice, opened from the Transcript or a call's set-up. */
async function captionSettings(page: Page, from: Locator): Promise<Locator> {
	await from.getByRole('button', { name: 'Caption settings' }).tap();
	const settings = page.getByRole('dialog', { name: 'Caption settings' });
	await expect(settings).toBeVisible();
	return settings;
}

async function close(page: Page, dialog: Locator): Promise<void> {
	await page.keyboard.press('Escape');
	await expect(dialog).toHaveCount(0);
}

/** Gets what captions need, from the row in `where` that offers it. */
async function download(where: Locator): Promise<void> {
	const row = where.getByTestId('captions-download');
	await expect(row).toContainText('24 MB, once');
	await row.getByRole('button', { name: 'Download what captions need' }).tap();
}

test('each person turns captions on for themselves, and reads them under every tab', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(90_000);
	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const board = new URL(page.url()).pathname;
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	const host = await withCaptions(page);
	await page.goto(board);

	const context = await browser.newContext({ ...testInfo.project.use });
	const phone = await context.newPage();
	const player = await withCaptions(phone);
	await phone.goto(`/join/${code}`);
	await takeFirstSeat(phone, 'Ann');

	const session = await openPane(page, 'Call');
	await session.getByText('Voice', { exact: true }).tap();
	// Hidden once the Storyteller's own set-up opens over the pane, which it does at once.
	await expect(
		page
			.getByTestId('call-switch')
			.getByRole('checkbox', { name: 'Voice', exact: true, includeHidden: true })
	).toBeChecked();

	// The player's set-up opens before their first call, with each choice off.
	const setup = phone.getByRole('dialog', { name: 'Voice and video' });
	await expect(setup).toBeVisible();
	const seat = phone.getByTestId('grim-seat').first();
	await expect(setup.getByRole('checkbox', { name: 'I sign' })).not.toBeChecked();
	// A signer sees their switch without scrolling, beside the camera's.
	await expect(setup.getByText('I sign', { exact: true })).toBeInViewport({ ratio: 1 });
	// Nor is it under the dialog's buttons, which stay over the end of a long list.
	expect(
		await setup.getByText('I sign', { exact: true }).evaluate((label) => {
			const { left, bottom } = label.getBoundingClientRect();
			return label.contains(document.elementFromPoint(left + 2, bottom - 2));
		})
	).toBe(true);
	// Every caption choice is in one window over the set-up, each off.
	const mine = await captionSettings(phone, setup);
	const choice = (name: string) => mine.getByRole('checkbox', { name, exact: true });
	for (const name of ['Show captions', 'Transcript', 'Caption my voice'])
		await expect(choice(name)).not.toBeChecked();
	// Downloading turns on what they came for; the row keeps its place through it, then offers
	// to delete it.
	const row = mine.getByTestId('captions-download');
	// Its place in the dialog, however far that is scrolled.
	const inDialog = () =>
		row.evaluate((of: HTMLElement) => [of.offsetTop, of.offsetWidth, of.offsetHeight]);
	const place = await inDialog();
	await download(mine);
	await expect(choice('Show captions')).toBeChecked();
	await expect(row).toContainText('On this device');
	await expect(row.getByRole('button', { name: 'Delete captions download' })).toBeVisible();
	expect(await inDialog()).toEqual(place);
	await expect(choice('Transcript')).not.toBeChecked();
	await expect(choice('Caption my voice')).not.toBeChecked();
	await close(phone, mine);
	await expect(setup).toBeVisible();
	await joinCall(phone);

	const strip = phone.getByTestId('call-captions');
	await expect(strip).toHaveText('Nobody else has captions on for their voice');
	player.agreed('Storyteller');
	await expect(strip).toHaveText('Captions on for Storyteller');
	const before = { strip: await strip.boundingBox(), seat: await seat.boundingBox() };
	await player.say('Storyteller', 'Good morning, everyone. Nobody died last night.');
	for (let i = 0; i < 6; i++)
		await player.say('Storyteller', `The town may talk for ${6 - i} minutes.`);
	await expect(strip.getByText('The town may talk for 1 minutes.')).toBeInViewport();
	// Lines never move the board, and the strip stays on the screen's other tabs.
	expect({ strip: await strip.boundingBox(), seat: await seat.boundingBox() }).toEqual(before);
	const under = (await phone.getByTestId('grim-seat').last().boundingBox())!;
	expect(under.y + under.height).toBeLessThanOrEqual((before.strip?.y ?? 0) + 1);
	await openTab(phone, 'Script');
	await expect(strip).toBeInViewport({ ratio: 0.99 });
	await openTab(phone, 'Chat');
	const box = (await strip.boundingBox())!;
	const chat = (await phone.getByTestId('chat-panel').boundingBox())!;
	expect(chat.y + chat.height).toBeLessThanOrEqual(box.y + 1);

	// The Storyteller has turned nothing on: no strip there until they do.
	await expect(page.getByTestId('call-captions')).toHaveCount(0);
	const theirs = page.getByRole('dialog', { name: 'Voice and video' });
	await expect(theirs).toBeVisible();
	const settings = await captionSettings(page, theirs);
	await settings.getByText('Show captions', { exact: true }).tap();
	await close(page, settings);
	await joinCall(page);
	await expect(page.getByTestId('call-captions')).toBeInViewport({ ratio: 0.99 });
	await closePane(page);
	// Turned on with nothing downloaded: the strip itself offers it.
	await download(page.getByTestId('call-captions'));
	await expect(page.getByTestId('call-captions')).toHaveText(
		'Nobody else has captions on for their voice'
	);
	// The board gives up the strip's height: nothing of it is under the strip.
	const top = (await page.getByTestId('call-captions').boundingBox())!.y;
	const bank = (await page.locator('[data-tray]').first().boundingBox())!;
	expect(bank.y + bank.height).toBeLessThanOrEqual(top + 1);
	host.agreed('Storyteller');
	await host.say('Storyteller', 'Is this thing on?');
	await expect(page.getByTestId('call-captions')).toContainText('Is this thing on?');
	await context.close();
});

// Trevor, 2026-12-22, captions on the live site: every place with the call has them, not only
// the grim: the Room, the set-up steps, and the lobby of a game with no Storyteller.
test('captions follow the call from the Room into the set-up, and into a lobby', async ({
	page
}) => {
	test.setTimeout(90_000);
	await addGameFiles(page, 'imposter');
	await page.addInitScript(() => localStorage.setItem('grim-games-room-name', '"Ann"'));
	const room = await withCaptions(page);
	await page.goto('/room');
	await toRoomCall(page);
	await page.getByTestId('call-switch').getByText('Voice', { exact: true }).tap();
	const setup = page.getByRole('dialog', { name: 'Voice and video' });
	const first = await captionSettings(page, setup);
	await download(first);
	await close(page, first);
	await joinCall(page);
	await page
		.getByRole('tab', { name: /^(Table|Room)$/ })
		.first()
		.tap();
	const strip = page.getByTestId('call-captions');
	await expect(strip).toBeInViewport({ ratio: 0.99 });
	await expect(strip).toHaveText('Nobody else has captions on for their voice');
	const box = async (of: Locator) => (await of.boundingBox())!;
	// The table gives up the strip's height, so nobody's seat is under it.
	const seat = await box(page.getByTestId('table-seat-0'));
	expect(seat.y + seat.height).toBeLessThanOrEqual((await box(strip)).y + 1);
	const before = await box(strip);
	room.agreed('Ann');
	for (let i = 1; i < 6; i++) await room.say('Ann', `Line ${i}`);
	await expect(strip.getByText('Line 5')).toBeInViewport();
	expect(await box(strip)).toEqual(before);

	// The Room's own pane lists them too, once its switch is on.
	const transcript = page.getByRole('tab', { name: 'Transcript', exact: true });
	if (!(await transcript.count())) await page.getByRole('tab', { name: /^Players/ }).tap();
	await transcript.tap();
	const settings = await captionSettings(page, page.getByTestId('transcript'));
	await settings.getByText('Writes down what you hear and say').tap();
	await close(page, settings);
	await room.say('Ann', 'Shall we start?');
	await expect(page.getByTestId('transcript').getByText('Shall we start?')).toBeInViewport();
	// Back to the Room's own view: the table on a phone, the Room tab where the pane is beside it.
	await page
		.getByRole('tab', { name: 'Table', exact: true })
		.or(page.getByRole('tab', { name: 'Room', exact: true }))
		.first()
		.tap();

	// The Storyteller's set-up steps: over the buttons, with room kept for it below the page.
	await page.getByTestId('room-become').tap();
	await page
		.getByRole('alertdialog', { name: 'Become the Storyteller?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await page.getByTestId('room-choose-game').tap();
	const choose = page.getByRole('dialog', { name: 'Choose game' });
	await choose.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/setup$/);
	await expect(strip).toBeInViewport({ ratio: 0.99 });
	const kept = await page.evaluate(() => {
		const bar = document.querySelector('.pinned-bottom')!.getBoundingClientRect().height;
		return parseFloat(getComputedStyle(document.body).paddingBottom) - bar;
	});
	expect(kept).toBeGreaterThanOrEqual(0);

	await createGame(page, 'Imposter', /\/word-games\/wildheart-imposter$/);
	await page.getByTestId('played-on').tap();
	await page.getByRole('option', { name: /Each player’s own device/ }).tap();
	// The same room, so its call goes on, at the game's own table.
	await expect(page.getByTestId('call-captions')).toBeVisible();
	await expect(page.getByTestId('call-mic')).toBeVisible();
});

// Trevor, 2026-12-23, "A: its own Transcript tab": what was said in the call, listed in the pane
// between Chat and Call, with a switch of its own in Caption settings. What it groups, finds and forgets is tested in
// core/transcribe and features/voice/TranscriptView.svelte.test.ts.
test('the Transcript lists what was said, for the Storyteller and a player, each for themselves', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(90_000);
	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const board = new URL(page.url()).pathname;
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	const host = await withCaptions(page);
	await page.goto(board);
	const context = await browser.newContext({ ...testInfo.project.use });
	const phone = await context.newPage();
	const player = await withCaptions(phone);
	await phone.goto(`/join/${code}`);
	await takeFirstSeat(phone, 'Ann');

	// In its place before the call is on, saying what it waits for.
	const mine = (await openPane(page, 'Transcript')).getByTestId('transcript');
	await expect(mine.getByRole('button', { name: 'Caption settings' })).toBeDisabled();
	await expect(mine).toContainText('Needs voice turned on');
	await (await openPane(page, 'Call')).getByText('Voice', { exact: true }).tap();
	await joinCall(page);
	await joinCall(phone);

	await openTab(phone, 'Transcript');
	const theirs = phone.getByTestId('transcript');
	const list = theirs.getByRole('log', { name: 'Transcript' });
	await expect(list).toContainText('Transcript is off');
	player.agreed('Storyteller', 'Ann');
	// Every choice, who is captioned by name, and which model writes, in one window.
	const settings = await captionSettings(phone, theirs);
	await expect(settings).toContainText('Captioned · 2');
	await expect(settings.getByText('Storyteller')).toBeVisible();
	await expect(settings.getByRole('checkbox', { name: 'Caption my voice' })).not.toBeChecked();
	await expect(settings).toContainText('They’re deleted when you leave the game.');
	await expect(settings).toContainText('Captions are written by Moonshine Tiny, version 1.');
	await download(settings);
	await expect(settings.getByRole('checkbox', { name: 'Transcript', exact: true })).toBeChecked();
	await close(phone, settings);
	const foot = theirs.getByRole('button', { name: 'Caption settings' });
	const before = await foot.boundingBox();
	await expect(phone.getByTestId('call-captions')).toHaveCount(0);
	for (let i = 1; i <= 30; i++)
		await player.say(i % 5 ? 'Storyteller' : 'Ann', `This is line ${i}.`);
	// The newest line shows, and the list alone scrolled: its foot never moved.
	await expect(list.getByText('This is line 30.')).toBeInViewport({ ratio: 1 });
	expect(await foot.boundingBox()).toEqual(before);
	await theirs.getByRole('searchbox', { name: 'Search names and words' }).fill('line 7');
	await expect(list.getByRole('listitem')).toHaveCount(1);
	await expect(list).toContainText('This is line 7.');

	// The Storyteller's is their own: nothing in it until they turn it on.
	await openPane(page, 'Transcript');
	await expect(mine.getByRole('log')).toContainText('Transcript is off');
	host.agreed('Storyteller', 'Ann');
	await download(mine);
	await host.say('Ann', 'I am the Card Counter.');
	await expect(mine.getByRole('log')).toContainText('I am the Card Counter.');
	await context.close();
});

// The whole of it, with nothing standing in for the model: a recorded voice comes over a real
// call connection, from another page that plays the Storyteller, and is read as text. The voice
// is from LibriSpeech (openslr.org/12, CC BY 4.0), reader 1272.
test('a voice in the call is written down on the device that hears it @data-check', async ({
	page,
	context
}) => {
	test.setTimeout(90_000);
	await context.grantPermissions(['microphone']);
	const other = await context.newPage();
	await other.goto('/about');
	const voice = readFileSync('e2e/sounds/librispeech-1272-128104-0000.ogg').toString('base64');

	let toPage: ((message: object) => void) | undefined;
	let names: Record<string, string> = {};
	await page.addInitScript(() => localStorage.setItem('grim-games-room-name', '"Ann"'));
	await page.routeWebSocket(/\/api\/room\//, (ws) => {
		const server = ws.connectToServer();
		// Told once: told again, a device in the call joins it afresh.
		let told = false;
		toPage = (message) => ws.send(JSON.stringify(message));
		ws.onMessage(async (raw) => {
			const message = JSON.parse(String(raw)) as Message;
			if (message.type === 'voice-join') toPage!({ type: 'voice-joined' });
			else if (message.type === 'voice-answer') await other.evaluate(hearsAnswer, message.sdp);
			else server.send(raw);
		});
		server.onMessage((raw) => {
			const message = JSON.parse(String(raw)) as Message;
			if (message.type === 'voice-view') {
				names = { ...(message.names as Record<string, string>), quilter: 'Quilter' };
				toPage!({ ...message, names });
			} else if (message.type === 'voice-unavailable') {
				if (!told) toPage!({ type: 'voice-ice', iceServers: [] });
				told = true;
			} else if (message.type !== 'voice-error') ws.send(raw);
		});
	});
	// What this device sends anywhere while it listens and writes.
	const sent: string[] = [];
	await page.goto('/room');
	await toRoomCall(page);
	await page.getByTestId('call-switch').getByText('Voice', { exact: true }).tap();
	const setup = page.getByRole('dialog', { name: 'Voice and video' });
	const first = await captionSettings(page, setup);
	await download(first);
	await expect(first.getByTestId('captions-download')).toContainText('On this device');
	// Downloaded once: it is still here the next time the app opens.
	await page.reload();
	const again = await captionSettings(page, setup);
	await expect(again.getByTestId('captions-download')).toContainText('On this device');
	await close(page, again);
	await joinCall(page);
	page.on('request', (request) => sent.push(request.url()));
	const strip = page.getByTestId('call-captions');
	await expect(strip).toHaveText('Nobody else has captions on for their voice');

	const sdp = await other.evaluate(talks, voice);
	toPage!({
		type: 'voice-transcribing',
		kept: false,
		me: false,
		speakers: ['quilter']
	});
	toPage!({ type: 'voice-offer', sdp, tracks: [{ mid: '0', speaker: 'quilter', track: 'voice' }] });
	// The recording: "Mister Quilter is the apostle of the middle classes and we are glad to
	// welcome his gospel".
	// While they talk, their name waits with dots; the words take its place.
	await expect(strip.getByTestId('talking')).toContainText('Quilter', { timeout: 40_000 });
	await expect(strip).toContainText(/Quilter .*apostle of the middle classes.*his gospel/i, {
		timeout: 40_000
	});
	await expect(strip.getByTestId('talking')).toHaveCount(0);
	// The app's own files carry nothing out: the captions' code, or a font first drawn just now.
	const own = /\/(_app\/immutable\/|captions-model\.worker|listen\.worklet)/;
	expect(sent.filter((url) => !own.test(url))).toEqual([]);
});

/** In the page that talks: plays the recording into a call connection, and gives its offer. */
async function talks(voice: string): Promise<string> {
	const audio = new AudioContext();
	const bytes = Uint8Array.from(atob(voice), (c) => c.charCodeAt(0));
	const buffer = await audio.decodeAudioData(bytes.buffer);
	const out = audio.createMediaStreamDestination();
	const pc = new RTCPeerConnection();
	pc.addTrack(out.stream.getAudioTracks()[0]!, out.stream);
	pc.addEventListener('connectionstatechange', () => {
		if (pc.connectionState !== 'connected') return;
		const source = new AudioBufferSourceNode(audio, { buffer });
		source.connect(out);
		source.start(audio.currentTime + 1);
	});
	Object.assign(window, { pc });
	await pc.setLocalDescription(await pc.createOffer());
	while (pc.iceGatheringState !== 'complete') await new Promise((done) => setTimeout(done, 50));
	return pc.localDescription!.sdp;
}

/** In the page that talks: the other end took its offer. */
async function hearsAnswer(sdp: unknown): Promise<void> {
	const { pc } = window as unknown as { pc: RTCPeerConnection };
	await pc.setRemoteDescription({ type: 'answer', sdp: String(sdp) });
}

/** A microphone that says the recording again and again, pausing between. */
async function speaks(page: Page) {
	const voice = readFileSync('e2e/sounds/librispeech-1272-128104-0000.ogg').toString('base64');
	await page.addInitScript((data) => {
		const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
		navigator.mediaDevices.getUserMedia = async (wanted) => {
			if (!wanted?.audio) return real(wanted);
			const audio = new AudioContext();
			await audio.resume();
			const buffer = await audio.decodeAudioData(
				Uint8Array.from(atob(data), (c) => c.charCodeAt(0)).buffer
			);
			const out = audio.createMediaStreamDestination();
			const say = () => {
				const source = new AudioBufferSourceNode(audio, { buffer });
				source.connect(out);
				source.onended = () => setTimeout(say, 2000);
				source.start();
			};
			say();
			return out.stream;
		};
	}, voice);
}

// The other half of the whole of it: your own words, from your own microphone, which the
// Transcript writes for you alone, so Caption my voice stays off.
test('your own voice is written down for you without Caption my voice @data-check', async ({
	page,
	context
}) => {
	test.setTimeout(90_000);
	await context.grantPermissions(['microphone']);
	await speaks(page);
	let names: Record<string, string> = {};
	let choice: unknown;
	await page.addInitScript(() => localStorage.setItem('grim-games-room-name', '"Ann"'));
	await page.routeWebSocket(/\/api\/room\//, (ws) => {
		const server = ws.connectToServer();
		// Told once: told again, a device in the call joins it afresh.
		let told = false;
		ws.onMessage((raw) => {
			const message = JSON.parse(String(raw)) as Message;
			if (message.type === 'voice-transcribe-me') choice = message.on;
			if (message.type === 'voice-join') ws.send(JSON.stringify({ type: 'voice-joined' }));
			else server.send(raw);
		});
		server.onMessage((raw) => {
			const message = JSON.parse(String(raw)) as Message;
			if (message.type === 'voice-view' && message.names)
				names = message.names as Record<string, string>;
			if (message.type === 'voice-unavailable') {
				if (!told) ws.send(JSON.stringify({ type: 'voice-ice', iceServers: [] }));
				told = true;
			} else if (message.type !== 'voice-error') ws.send(raw);
		});
	});
	await page.goto('/room');
	await toRoomCall(page);
	await page.getByTestId('call-switch').getByText('Voice', { exact: true }).tap();
	await joinCall(page);
	await openTab(page, 'Transcript');
	const transcript = page.getByTestId('transcript');
	await download(transcript);
	await expect(transcript.getByTestId('talking')).toContainText('Ann', { timeout: 40_000 });
	await expect(transcript.getByRole('log')).toContainText(/apostle of the middle classes/i, {
		timeout: 40_000
	});
	await expect(transcript.getByRole('listitem').first()).toContainText('Ann');
	expect(Object.values(names)).toContain('Ann');
	expect(choice).toBeUndefined();
	// Off lets go of the microphone, and on opens it again: that one is written down too.
	const mic = page.getByTestId('call-mic');
	await mic.tap();
	await expect(mic).toHaveAccessibleName('Turn microphone on');
	await mic.tap();
	await expect(mic).toHaveAccessibleName('Turn microphone off');
	const lines = transcript.getByRole('log').locator('p');
	const before = await lines.count();
	await expect.poll(() => lines.count(), { timeout: 40_000 }).toBeGreaterThan(before);
});
