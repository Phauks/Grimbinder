import { spawn, type ChildProcess } from 'node:child_process';
import { openSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { chooseScript, toBoard } from '../../e2e/new-game.ts';
import { closePane, openPane } from '../../e2e/players.ts';
import { openProfile, setPlayerName } from '../../e2e/player-name.ts';
import { openTab, playerFrame } from '../../e2e/tabs.ts';
import { joinCall } from '../../e2e/call-service.ts';
import { signIn } from '../../e2e/admin.ts';

const PLAYERS = Number(process.env.PLAYERS) || 3;
const PORT = 9900;

/** Keeps the page's sockets and connections where the test can ask about them. */
async function watched(page: Page): Promise<void> {
	await page.addInitScript(() => {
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
			}
			override send(d: string | ArrayBufferLike | Blob | ArrayBufferView): void {
				if (typeof d === 'string' && d.includes('"hello"')) {
					const said = JSON.parse(d) as { role?: string; key: string };
					if (said.role === 'host') w.key = said.key;
				}
				super.send(d);
			}
		};
	});
}

interface Heard {
	port?: number;
	voices: number;
	faces: number;
	sizes: string[];
}

/** Whose voices and pictures arrive here in the next second, and from which port. */
async function heard(page: Page): Promise<Heard> {
	return page.evaluate(async () => {
		const pc = (window as unknown as { pcs: RTCPeerConnection[] }).pcs.findLast(
			(p) => p.connectionState === 'connected'
		);
		if (!pc) return { voices: 0, faces: 0, sizes: [] };
		const read = async () => {
			const got = new Map<string, { kind: string; n: number; size: string }>();
			let port: number | undefined;
			const all = await pc.getStats();
			all.forEach((s) => {
				if (s.type === 'inbound-rtp')
					got.set(s.id, {
						kind: s.kind,
						n: s.kind === 'video' ? (s.framesDecoded ?? 0) : s.packetsReceived,
						size: `${s.frameWidth}x${s.frameHeight}`
					});
				if (s.type === 'candidate-pair' && s.nominated && s.state === 'succeeded')
					port = all.get(s.remoteCandidateId)?.port;
			});
			return { got, port };
		};
		const a = await read();
		await new Promise((r) => setTimeout(r, 1000));
		const b = await read();
		const live = [...b.got].filter(([id, s]) => s.n > (a.got.get(id)?.n ?? 0)).map(([, s]) => s);
		return {
			port: b.port,
			voices: live.filter((s) => s.kind === 'audio').length,
			faces: live.filter((s) => s.kind === 'video').length,
			sizes: live.filter((s) => s.kind === 'video').map((s) => s.size)
		};
	});
}

/** Waits until every page gets everyone else's voice and face; how long that took. */
async function allHear(pages: Page[], fromProgram: boolean, since: number): Promise<number> {
	const n = pages.length - 1;
	await expect(async () => {
		const all = await Promise.all(pages.map(heard));
		const ok = all.every((h) => h.voices >= n && h.faces >= n && (h.port === PORT) === fromProgram);
		if (!ok) throw new Error(JSON.stringify(all));
	}).toPass({ timeout: 60_000, intervals: [100] });
	return (Date.now() - since) / 1000;
}

/** Turns this device's camera on, if it isn't. */
async function cameraOn(page: Page): Promise<void> {
	const sends = () =>
		page.evaluate(() =>
			(window as unknown as { pcs: RTCPeerConnection[] }).pcs.some((p) =>
				p.getSenders().some((s) => s.track?.kind === 'video')
			)
		);
	await expect(page.getByTestId('call-camera')).toBeEnabled();
	await page.waitForTimeout(700);
	if (!(await sends())) await page.getByTestId('call-camera').tap();
	await expect.poll(sends).toBe(true);
}

let program: ChildProcess | undefined;
test.afterAll(() => program?.kill('SIGKILL'));

test('the app’s call moves to the program and back', async ({ page, browser }, info) => {
	const log = (s: string) => console.log(s);
	await watched(page);
	await signIn(page, 'phone-admin-1@example.com');
	await page.goto('/new');
	await chooseScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const board = new URL(page.url()).pathname;
	await page.goto(`${board}/room`);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	await page.goto(board);

	const phones = await Promise.all(
		Array.from({ length: PLAYERS }, async (_, i) => {
			const context = await browser.newContext({ ...info.project.use });
			const phone = await context.newPage();
			await watched(phone);
			await phone.goto(`/join/${code}`);
			await expect(playerFrame(phone).first()).toBeVisible();
			if (i) await phone.waitForTimeout(200 * i);
			await openProfile(phone);
			await setPlayerName(phone, `Player ${i + 1}`);
			await phone.keyboard.press('Escape');
			await openTab(phone, 'Grim');
			return phone;
		})
	);
	const session = await openPane(page, 'Call');
	await session.getByText('Voice', { exact: true }).tap();
	// Signed in, so the account has said its age already.
	await page.getByRole('button', { name: 'Join the call' }).tap();
	await session.getByText('Video', { exact: true }).tap();
	await closePane(page);
	const everyone = [page, ...phones];
	let t = Date.now();
	for (const p of everyone) {
		if (p !== page) await joinCall(p);
		await cameraOn(p);
	}
	log(`on Cloudflare's stand-in after ${(await allHear(everyone, false, t)).toFixed(1)} s`);

	const start = async () => {
		const key = await page.evaluate(async (path) => {
			const w = window as unknown as { key: string };
			const made = await fetch(path, {
				method: 'POST',
				headers: { Authorization: `Bearer ${w.key}` }
			});
			if (!made.ok) throw new Error(`no key: ${made.status}`);
			return ((await made.json()) as { key: string }).key;
		}, `/api/room/${code}/call-host`);
		const out = openSync('/tmp/ch/program.log', 'a');
		const ws = info.project.use.baseURL!.replace('http', 'ws').replace('localhost', '127.0.0.1');
		program = spawn(
			process.env.PROGRAM ?? '/tmp/ch/callhost',
			[
				'-link',
				`${ws}/api/room/${code}/call-host`,
				'-key',
				key,
				'-port',
				String(PORT),
				'-loopback',
				'-stun',
				'',
				'-upnp=false',
				'-stats'
			],
			{ stdio: ['ignore', out, out] }
		);
	};
	t = Date.now();
	await start();
	log(
		`program started: everyone moved to it after ${(await allHear(everyone, true, t)).toFixed(1)} s`
	);

	// HD: one person shows another's face big.
	await openTab(phones[0], 'Call');
	await phones[0].getByTestId('call-view').getByText('Beside the board', { exact: true }).tap();
	await phones[0]
		.getByTestId('call-tile')
		.filter({ hasText: 'Storyteller' })
		.locator('.enlarge')
		.tap();
	t = Date.now();
	await expect(async () => {
		expect((await heard(phones[0])).sizes).toContain('960x720');
	})
		.toPass({ timeout: 25_000 })
		.catch(async () => log(`no HD: ${JSON.stringify(await heard(phones[0]))}`));
	log(
		`big face after ${((Date.now() - t) / 1000).toFixed(1)} s: ${(await heard(phones[0])).sizes.join(' ')}`
	);
	await page.screenshot({ path: '/tmp/ch/host.png' });
	await phones[0].screenshot({ path: '/tmp/ch/player.png' });

	/** The big face's size, once it is what it should be. */
	const bigFace = async (want: string) => {
		const from = Date.now();
		let sizes: string[] = [];
		while (Date.now() - from < 14_000) {
			sizes = (await heard(phones[0])).sizes;
			if (sizes.includes(want)) break;
		}
		return `${sizes.join(' ')} after ${((Date.now() - from) / 1000).toFixed(1)} s more`;
	};
	t = Date.now();
	program!.kill('SIGINT');
	log(
		`program closed: everyone back on our servers after ${(await allHear(everyone, false, t)).toFixed(1)} s`
	);

	log(`and the big face there: ${await bigFace('640x480')}`);

	await start();
	await allHear(everyone, true, Date.now());
	log(`on the program again, the big face: ${await bigFace('960x720')}`);
	t = Date.now();
	program!.kill('SIGSTOP');
	// What a player sees meanwhile.
	await phones[0].waitForTimeout(4500);
	await phones[0].screenshot({ path: '/tmp/ch/player-frozen.png' });
	log(
		`computer asleep (program frozen): everyone back on our servers after ${(await allHear(everyone, false, t)).toFixed(1)} s`
	);
	log(`and the big face there: ${await bigFace('640x480')}`);
	program!.kill('SIGCONT');
	t = Date.now();
	log(`it woke: everyone on it again after ${(await allHear(everyone, true, t)).toFixed(1)} s`);
});
