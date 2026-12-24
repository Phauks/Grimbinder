import { spawn, type ChildProcess } from 'node:child_process';
import { readFileSync, openSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { chooseScript, toBoard } from '../../e2e/new-game.ts';
import { openPane } from '../../e2e/players.ts';
import { takeFirstSeat } from '../../e2e/player-name.ts';
import { joinCall } from '../../e2e/call-service.ts';

// SPIKE: live captions, with nothing faked but the microphone: the Storyteller's is a recorded
// voice (LibriSpeech, openslr.org/12, CC BY 4.0), which reaches the player through the program.

const PORT = 9900;
let program: ChildProcess | undefined;
test.afterAll(() => program?.kill('SIGKILL'));

async function watched(page: Page, voice?: string): Promise<void> {
	await page.addInitScript((recording) => {
		const w = window as unknown as { pcs: RTCPeerConnection[]; socks: WebSocket[]; key?: string };
		w.pcs = [];
		w.socks = [];
		const Pc = window.RTCPeerConnection;
		window.RTCPeerConnection = class extends Pc {
			constructor(c?: RTCConfiguration) {
				super({ ...c, iceServers: [] });
				w.pcs.push(this);
			}
		};
		const Ws = window.WebSocket;
		window.WebSocket = class extends Ws {
			constructor(u: string | URL, p?: string | string[]) {
				super(u, p);
				w.socks.push(this);
				this.addEventListener('message', (e: MessageEvent<string>) => {
					if (typeof e.data === 'string' && e.data.includes('"voice-call-host"'))
						w.key = (JSON.parse(e.data) as { key: string }).key;
				});
			}
		};
		if (!recording) return;
		const own = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
		navigator.mediaDevices.getUserMedia = async (want) => {
			if (!want?.audio) return own(want);
			const audio = new AudioContext();
			await audio.resume();
			const bytes = Uint8Array.from(atob(recording), (c) => c.charCodeAt(0));
			const buffer = await audio.decodeAudioData(bytes.buffer);
			const out = audio.createMediaStreamDestination();
			const say = () => {
				const source = new AudioBufferSourceNode(audio, { buffer });
				source.connect(out);
				source.start();
			};
			setInterval(say, (buffer.duration + 3) * 1000);
			return out.stream;
		};
	}, voice);
}

/** The port the call comes from: the program's, or the stand-in for Cloudflare's. */
const from = (page: Page) =>
	page.evaluate(async () => {
		const pc = (window as unknown as { pcs: RTCPeerConnection[] }).pcs.findLast(
			(p) => p.connectionState === 'connected'
		);
		const all = await pc?.getStats();
		let port: number | undefined;
		all?.forEach((s) => {
			if (s.type === 'candidate-pair' && s.nominated && s.state === 'succeeded')
				port = all.get(s.remoteCandidateId)?.port;
		});
		return port;
	});

const level = (page: Page) =>
	page.evaluate(async () => {
		const out: string[] = [];
		for (const pc of (window as unknown as { pcs: RTCPeerConnection[] }).pcs)
			(await pc.getStats()).forEach((s) => {
				if (s.kind === 'audio' && /inbound-rtp|media-source/.test(s.type))
					out.push(
						`${s.type} level ${s.audioLevel} energy ${s.totalAudioEnergy} packets ${s.packetsReceived} ${pc.connectionState}`
					);
			});
		return out.join(' | ');
	});
const HEARD = /apostle of the middle classes.*his gospel/is;

test('live captions through the program', async ({ page, browser }, info) => {
	for (const p of [page]) p.on('console', (m) => console.log('ST:', m.text().slice(0, 200)));
	const voice = readFileSync('e2e/sounds/librispeech-1272-128104-0000.ogg').toString('base64');
	await watched(page, voice);
	await page.goto('/new');
	await chooseScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const board = new URL(page.url()).pathname;
	await page.goto(`${board}/room`);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	await page.goto(board);
	const phone = await (await browser.newContext({ ...info.project.use })).newPage();
	await watched(phone);
	phone.on('console', (m) => console.log('P:', m.text().slice(0, 200)));
	await phone.goto(`/join/${code}`);
	await takeFirstSeat(phone, 'Ann');

	const session = await openPane(page, 'Call');
	await session.getByText('Voice', { exact: true }).tap();
	const theirs = page.getByRole('dialog', { name: 'Voice and video' });
	await theirs.getByText('Caption my voice', { exact: true }).tap();
	await joinCall(page);
	const setup = phone.getByRole('dialog', { name: 'Voice and video' });
	await setup.getByRole('button', { name: 'Download what captions need' }).tap();
	await expect(setup.getByRole('checkbox', { name: 'Show captions' })).toBeChecked();
	await joinCall(phone);
	await expect.poll(() => from(phone)).toBeTruthy();
	console.log(`call from port ${await from(phone)} (Cloudflare's stand-in)`);

	const strip = phone.getByTestId('call-captions');
	if (!process.env.STRAIGHT) {
		await expect(strip)
			.toContainText(HEARD, { timeout: 30_000 })
			.catch(() => console.log('nothing written on the stand-in'));
		console.log(`stand-in: ${await strip.textContent()}`);
		console.log('sent', await level(page), '\nheard', await level(phone));
	}
	const key = await page.evaluate(async () => {
		const w = window as unknown as { socks: WebSocket[]; key?: string };
		for (const s of w.socks)
			if (s.readyState === 1 && s.url.includes('/api/room/'))
				s.send(JSON.stringify({ type: 'voice-call-host' }));
		while (!w.key) await new Promise((r) => setTimeout(r, 20));
		return w.key;
	});
	const out = openSync('/tmp/ch/program.log', 'a');
	const ws = info.project.use.baseURL!.replace('http', 'ws').replace('localhost', '127.0.0.1');
	program = spawn(
		'/tmp/ch/callhost',
		['-link', `${ws}/api/room/${code}/call-host`, '-key', key, '-port', String(PORT)].concat([
			'-loopback',
			'-stun',
			'',
			'-upnp=false',
			'-stats'
		]),
		{ stdio: ['ignore', out, out] }
	);
	await expect.poll(() => from(phone), { timeout: 20_000 }).toBe(PORT);
	const before = await strip.textContent();
	const t = Date.now();
	setTimeout(
		async () => console.log('program: sent', await level(page), '\nheard', await level(phone)),
		20_000
	);
	await expect(strip).toContainText(HEARD, {
		timeout: 60_000
	});
	expect(await from(phone)).toBe(PORT);
	console.log(`through the program after ${((Date.now() - t) / 1000).toFixed(1)} s`);
	console.log(`before: ${before}\nafter: ${await strip.textContent()}`);
	await phone.screenshot({ path: '/tmp/ch/captions.png' });
});
