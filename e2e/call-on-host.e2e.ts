import { expect, test, type Locator, type Page } from '@playwright/test';
import { chromiumPath } from '../scripts/lib/chromium-path.ts';
import { BRAND } from '../src/lib/core/brand.ts';
import { chooseScript, toBoard } from './new-game.ts';
import { openProfile, setPlayerName, sitInSeat } from './player-name.ts';
import { openPane } from './players.ts';
import { toCall } from './table-rooms.ts';
import { openTab, playerFrame } from './tabs.ts';

// A call that someone's own computer carries (plan M197): offering it in Servers, the Storyteller's
// pick, its owner's yes, and what each person is asked before their device connects to it. The
// program is played by this test, over the socket the real one opens; its own tests are in
// programs/call-host.
test.use({
	channel: 'chromium',
	launchOptions: { executablePath: chromiumPath(), args: ['--use-fake-device-for-media-stream'] }
});

/** The program runs on computers only, so the Storyteller's browser says it is on one. */
const COMPUTER =
	'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';

/** Connects as the program does when its link opens it, and answers all it is asked. */
async function program(baseURL: string, code: string, key: string): Promise<() => void> {
	const headers = { Authorization: `Bearer ${key}`, 'Call-Host-Format': '1' };
	// Node's own WebSocket takes headers, which a browser's can't send.
	const Socket = WebSocket as unknown as new (url: string, more: object) => WebSocket;
	const ws = new Socket(`${baseURL.replace(/^http/, 'ws')}/api/room/${code}/call-host`, {
		headers
	});
	const say = (message: object) => ws.send(JSON.stringify(message));
	ws.onmessage = ({ data }) => {
		const asked = JSON.parse(String(data)) as { type: string; id: number };
		if (asked.type === 'ask')
			say({ type: 'answer', id: asked.id, status: 200, body: { sessionId: `s${asked.id}` } });
	};
	await new Promise((open, failed) => {
		ws.onopen = open;
		ws.onerror = () => failed(new Error('The room turned the program away'));
	});
	say({ type: 'speed', up: 22 });
	const beat = setInterval(() => say({ type: 'beat' }), 1000);
	return () => {
		clearInterval(beat);
		ws.close(1000);
	};
}

const OURS = `${BRAND.shortName} servers`;

/** Servers, in the pane's Call view. */
async function serversOf(page: Page) {
	return (await toCall(page)).getByTestId('call-servers');
}

const server = (servers: Locator, name: string) =>
	servers.getByRole('radio', { name: new RegExp(`^${name}`) });

/** Everyone's switch, on: the first time, they say they are 18 or over. */
async function offers(page: Page, servers: Locator): Promise<void> {
	await servers.getByText('Offer my computer').tap();
	const adult = page.getByRole('alertdialog');
	await expect(adult).toContainText('Every player can see your computer’s internet address');
	await adult.getByText('I’m 18 or over').tap();
	await adult.getByRole('button', { name: 'Confirm' }).tap();
}

/**
 * This computer downloaded our own app, or has only the program before it, and nothing on this
 * machine takes their links; the links that were followed.
 */
async function hasDownloaded(page: Page, what: 'app-calls' | 'call-program'): Promise<string[]> {
	const followed: string[] = [];
	await page.exposeFunction('followed', (link: string) => void followed.push(link));
	await page.addInitScript((what) => {
		localStorage.setItem(`grim-games:${what}:v1`, 'true');
		addEventListener('click', (event) => {
			const link = event.target;
			if (!(link instanceof HTMLAnchorElement) || !link.href.includes('://call/')) return;
			event.preventDefault();
			(window as unknown as { followed: (link: string) => void }).followed(link.href);
		});
	}, what);
	return followed;
}

/** Sits the player `name` in the first seat, where a retry's new game has them already. */
async function takeSeat(player: Page, name: string): Promise<void> {
	await expect(playerFrame(player).first()).toBeVisible();
	await openProfile(player);
	await setPlayerName(player, name);
	await player.keyboard.press('Escape');
	await openTab(player, 'Grim');
	const seated = player.getByRole('button', { name: `Seat 1: ${name}, you` });
	const offered = player.locator('[data-testid="seating-offered"][data-seat="1"]');
	await expect(seated.or(offered).first()).toBeVisible();
	if (!(await seated.isVisible())) await sitInSeat(player, 1);
}

/** A game with its room open and voice on; the room's code. */
async function roomWithVoice(page: Page): Promise<string> {
	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const board = new URL(page.url()).pathname;
	await page.goto(`${board}/room`);
	const shown = page.getByTestId('share-code');
	await expect(shown).toHaveText(/^\s*\d{3}\s*\d{3}\s*$/);
	const code = (await shown.textContent())!.replace(/\s/g, '');
	await page.goto(board);
	const pane = await openPane(page, 'Call');
	await pane.getByText('Voice', { exact: true }).tap();
	return code;
}

test('a player offers their computer, the Storyteller picks it, and everyone is asked first', async ({
	page,
	browser,
	baseURL
}, testInfo) => {
	test.setTimeout(90_000);
	const code = await roomWithVoice(page);
	const servers = await serversOf(page);
	await expect(server(servers, OURS)).toBeChecked();

	const theirs = await browser.newContext({
		...testInfo.project.use,
		userAgent: COMPUTER,
		permissions: ['microphone', 'camera']
	});
	const ann = await theirs.newPage();
	const followed = await hasDownloaded(ann, 'app-calls');
	await ann.goto(`/join/${code}`);
	await openTab(ann, 'Grim');
	await takeSeat(ann, 'Ann');
	const anns = await serversOf(ann);
	await expect(server(anns, OURS)).toBeDisabled();
	const height = (await anns.boundingBox())!.height;
	const made = ann.waitForResponse((answer) => answer.url().endsWith('/call-host'));
	await offers(ann, anns);
	const { key } = (await (await made).json()) as { key: string };
	expect((await anns.boundingBox())!.height).toBe(height);
	expect(followed).toEqual([`games.grim.saloon://call/${code}#${key}`]);
	// The app asks Ann before it runs anything, and Servers says so.
	await expect(anns).toContainText('Press “Run it” in Midnight Saloon');
	expect((await anns.boundingBox())!.height).toBe(height);
	const close = await program(baseURL!, code, key);
	await expect(server(anns, 'Your computer')).toBeVisible();
	await expect(servers).toContainText('Up to 1080p with');

	// The Storyteller is told what Ann could learn, then Ann is asked. A no changes nothing.
	const pick = async () => {
		await servers.getByText('Ann’s computer').tap();
		const told = page.getByRole('alertdialog', { name: 'Move the call to Ann’s computer?' });
		await expect(told).toContainText('could work out who talks in private');
		await told.getByRole('button', { name: 'Confirm' }).tap();
		await expect(servers).toContainText('Waiting for Ann to agree');
	};
	const asked = ann.getByRole('dialog', { name: 'Run the call on your computer?' });
	await pick();
	await expect(server(servers, OURS)).toBeChecked();
	await asked.getByRole('button', { name: 'Cancel' }).tap();
	await expect(servers).not.toContainText('Waiting for Ann to agree');
	await expect(server(servers, OURS)).toBeChecked();
	await pick();
	await asked.getByRole('button', { name: 'Run it here' }).tap();
	await expect(asked).toBeHidden();
	// This server has no call service, so the call only starts now: the set-up asks Ann, but not
	// about her own computer.
	const setup = ann.getByRole('dialog', { name: 'Voice and video' });
	await expect(setup).toBeVisible();
	await ann.keyboard.press('Escape');
	await expect(server(anns, 'Your computer')).toBeChecked();

	// The Storyteller's device asks before it connects there. This server has no relay to hide behind.
	const joins = page.getByRole('dialog', { name: 'This call runs on Ann’s computer' });
	await expect(joins).toContainText('can see your internet address');
	await expect(joins.getByRole('checkbox', { name: 'Hide my internet address' })).toBeDisabled();
	// Staying out lasts until they press their microphone.
	await joins.getByRole('button', { name: 'Cancel' }).tap();
	await expect(joins).toBeHidden();
	await expect(server(servers, 'Ann’s computer')).toBeChecked();

	// Taken back, the call is on our servers again.
	await anns.getByText('Offer my computer').tap();
	await expect(server(servers, OURS)).toBeChecked();
	await expect(server(servers, 'Ann’s computer')).toHaveCount(0);
	close();
	await theirs.close();
});

test('a device that can’t host gets the way to Downloads, in a new tab', async ({ page }) => {
	await roomWithVoice(page);
	const servers = await serversOf(page);
	await expect(servers.getByText('Offer my computer')).toHaveCount(0);
	const opened = page.waitForEvent('popup');
	await servers.getByTestId('call-downloads').tap();
	await expect(
		(await opened).getByRole('table', { name: 'The web app and the desktop app' })
	).toBeVisible();
	await expect(servers).toBeVisible();
});

test('a computer with only the old program still uses it, and is told of the app', async ({
	browser
}, testInfo) => {
	const context = await browser.newContext({ ...testInfo.project.use, userAgent: COMPUTER });
	const page = await context.newPage();
	const followed = await hasDownloaded(page, 'call-program');
	const code = await roomWithVoice(page);
	const servers = await serversOf(page);
	await expect(servers).toContainText('Host is now part of Midnight Saloon');
	await expect(servers.getByTestId('call-downloads')).toBeVisible();
	await offers(page, servers);
	await expect.poll(() => followed[0]).toContain(`grim-games-host://call/${code}#`);
	await context.close();
});

test('our own app carries the call itself, and asks before it closes', async ({
	browser,
	baseURL
}, testInfo) => {
	test.setTimeout(90_000);
	const context = await browser.newContext({ ...testInfo.project.use, userAgent: COMPUTER });
	const page = await context.newPage();
	let code = '';
	let end = () => {};
	const asked: string[] = [];
	// What the app's own side does for the page (programs/app/native/src/carry.rs).
	await page.exposeFunction('inApp', async (command: string, args?: { key: string }) => {
		asked.push(command.replace('plugin:saloon|', ''));
		if (command.endsWith('carry_start')) end = await program(baseURL!, code, args!.key);
		if (command.endsWith('carry_stop')) end();
		return true;
	});
	await page.addInitScript(() => {
		const { inApp } = window as unknown as { inApp: unknown };
		// Its first opening's question is first-open.e2e.ts's.
		localStorage.setItem('grim-games:first-open', 'yes');
		Object.assign(window, {
			saloonApp: { system: 'windows', version: '0.1.0', can: ['carry'] },
			__TAURI_INTERNALS__: { invoke: inApp }
		});
	});
	code = await roomWithVoice(page);
	const servers = await serversOf(page);
	await offers(page, servers);
	await expect(servers).toContainText('Up to 1080p with');
	expect(asked).toEqual(['carry_start']);
	// Your own needs nobody else's yes.
	await servers.getByText('Your computer').tap();
	// The call starts now, so the set-up covers Servers.
	await page
		.getByRole('dialog', { name: 'Voice and video' })
		.getByRole('button', { name: 'Join the call' })
		.tap();
	await expect(server(servers, 'Your computer')).toBeChecked();

	// The app sends this when its window is closed with the call on it, and closes if nobody answers.
	const answered = () =>
		page.evaluate(() => !dispatchEvent(new CustomEvent('saloon-close', { cancelable: true })));
	expect(await answered()).toBe(true);
	const closing = page.getByRole('alertdialog', { name: 'Close the app?' });
	await expect(closing).toContainText('This computer carries your call');
	await closing.getByRole('button', { name: 'Cancel' }).tap();
	expect(asked).not.toContain('close_app');
	await answered();
	await closing.getByRole('button', { name: 'Confirm' }).tap();
	await expect.poll(() => asked).toContain('close_app');

	// Taken back, the app has nothing left to carry.
	await (await serversOf(page)).getByText('Offer my computer').tap();
	await expect.poll(() => asked.at(-1)).toBe('carry_stop');
	await expect(server(servers, OURS)).toBeChecked();
	await context.close();
});
