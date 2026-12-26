import { expect, test, type Page } from '@playwright/test';
import { chromiumPath } from '../scripts/lib/chromium-path.ts';
import { chooseScript, toBoard } from './new-game.ts';
import { openProfile, setPlayerName, sitInSeat } from './player-name.ts';
import { openPane } from './players.ts';
import { openTab, playerFrame } from './tabs.ts';

// A call that the Storyteller's own computer carries (plan M197): choosing it in Change call, and
// what each player is asked before their device connects to that computer. The program is played by
// this test, over the socket the real one opens; its own tests are in programs/call-host.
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
	let up = 7;
	ws.onmessage = ({ data }) => {
		const asked = JSON.parse(String(data)) as { type: string; id: number };
		if (asked.type === 'speed') say({ type: 'speed', up: (up = 22) });
		if (asked.type === 'ask')
			say({ type: 'answer', id: asked.id, status: 200, body: { sessionId: `s${asked.id}` } });
	};
	await new Promise((open, failed) => {
		ws.onopen = open;
		ws.onerror = () => failed(new Error('The room turned the program away'));
	});
	say({ type: 'speed', up });
	const beat = setInterval(() => say({ type: 'beat' }), 1000);
	return () => {
		clearInterval(beat);
		ws.close(1000);
	};
}

/** Change call, from the pane's Call view. */
async function changeCall(page: Page) {
	const pane = await openPane(page, 'Call');
	await pane.getByTestId('call-place-open').tap();
	return page.getByRole('dialog', { name: 'Call', exact: true });
}

async function pickPlace(page: Page, name: string): Promise<void> {
	await page.getByTestId('call-where').tap();
	await page.getByRole('option', { name }).tap();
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
	await page.goto('/new');
	await chooseScript(page, 'Trouble Brewing');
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

/** Change call at Your computer, once the Storyteller has said they're 18 or over. */
async function askForMine(page: Page) {
	const call = await changeCall(page);
	await pickPlace(page, 'Your computer');
	const adult = page.getByRole('alertdialog');
	await expect(adult).toContainText('Every player can see your computer’s internet address');
	await adult.getByText('I’m 18 or over').tap();
	await adult.getByRole('button', { name: 'Confirm' }).tap();
	return call;
}

test('the Storyteller moves the call to their computer, and a player is asked first', async ({
	browser,
	baseURL
}, testInfo) => {
	test.setTimeout(120_000);
	const context = await browser.newContext({ ...testInfo.project.use, userAgent: COMPUTER });
	const page = await context.newPage();
	await page.addInitScript(() => {
		// This computer has the program already.
		localStorage.setItem('grim-games:call-program:v1', 'true');
		// Nothing on this machine takes the link that opens it.
		addEventListener('click', (event) => {
			const link = event.target;
			if (link instanceof HTMLAnchorElement && link.protocol === 'grim-games-host:')
				event.preventDefault();
		});
	});
	const code = await roomWithVoice(page);
	const call = await askForMine(page);
	const mine = call.getByTestId('call-mine');
	await expect(mine).toContainText('Not open');
	await expect(mine).toContainText('Not tested yet');
	await expect(mine).toContainText('Windows warns you the first time');
	const save = call.getByRole('button', { name: 'Save' });
	await expect(save).toBeDisabled();
	const height = (await mine.boundingBox())!.height;

	const made = page.waitForResponse((answer) => answer.url().endsWith('/call-host'));
	await mine.getByRole('button', { name: 'Open it' }).tap();
	const { key } = (await (await made).json()) as { key: string };
	const close = await program(baseURL!, code, key);
	await expect(mine).toContainText('Open on this computer');
	await expect(mine).toContainText('Upload 7.0 Mbps');
	await expect(save).toBeEnabled();
	await mine.getByRole('button', { name: 'Test again' }).tap();
	await expect(mine).toContainText('Upload 22 Mbps');
	await expect(mine).toContainText('in HD');
	expect((await mine.boundingBox())!.height).toBe(height);

	// Somebody in the room before the call moves.
	const theirs = await browser.newContext({
		...testInfo.project.use,
		permissions: ['microphone', 'camera']
	});
	const player = await theirs.newPage();
	await player.goto(`/join/${code}`);
	await openTab(player, 'Grim');
	await takeSeat(player, 'Ann');
	const asked = player.getByRole('dialog', {
		name: 'This call runs on the Storyteller’s computer'
	});
	await expect(asked).toHaveCount(0);

	await save.tap();
	await expect(call).toBeHidden();
	await expect(asked).toBeVisible();
	await expect(asked).toContainText('can see your internet address');
	// This server has no relay to hide behind.
	await expect(asked.getByRole('checkbox', { name: 'Hide my internet address' })).toBeDisabled();

	// Staying out lasts until they press their microphone.
	await asked.getByRole('button', { name: 'Cancel' }).tap();
	await expect(asked).toBeHidden();
	await player.getByTestId('call-mic').tap();
	await asked.getByRole('button', { name: 'Join the call' }).tap();
	await expect(asked).toBeHidden();
	await expect(player.getByRole('dialog', { name: 'Voice and video' })).toBeVisible();

	// The Storyteller, whose own computer it is, only has the usual set-up. Then back to our servers.
	await page
		.getByRole('dialog', { name: 'Voice and video' })
		.getByRole('button', { name: 'Join the call' })
		.tap();
	const again = await changeCall(page);
	await expect(again.getByTestId('call-mine')).toBeVisible();
	await pickPlace(page, 'Our servers');
	await again.getByRole('button', { name: 'Save' }).tap();
	const after = await changeCall(page);
	await expect(after.getByTestId('call-where')).toContainText('Our servers');
	close();
	await context.close();
	await theirs.close();
});

test('our own app carries the call itself, and asks before it closes', async ({
	browser,
	baseURL
}, testInfo) => {
	test.setTimeout(120_000);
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
	const call = await askForMine(page);
	const mine = call.getByTestId('call-mine');
	await expect(mine).toContainText('Not started');
	await expect(mine).not.toContainText('Windows warns you');
	await expect(call.getByRole('button', { name: 'Download it again' })).toHaveCount(0);
	const { height } = (await mine.boundingBox())!;

	await mine.getByRole('button', { name: 'Start' }).tap();
	await expect(mine).toContainText('Ready on this computer');
	await expect(mine).toContainText('Upload 7.0 Mbps');
	expect((await mine.boundingBox())!.height).toBe(height);
	await mine.getByRole('button', { name: 'Stop' }).tap();
	await expect(mine).toContainText('Not started');
	expect(asked).toEqual(['carry_start', 'carry_stop']);

	await mine.getByRole('button', { name: 'Start' }).tap();
	await call.getByRole('button', { name: 'Save' }).tap();
	await expect(call).toBeHidden();
	await page
		.getByRole('dialog', { name: 'Voice and video' })
		.getByRole('button', { name: 'Join the call' })
		.tap();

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

	// Back on our servers, the app has nothing left to carry.
	await changeCall(page);
	await pickPlace(page, 'Our servers');
	await call.getByRole('button', { name: 'Save' }).tap();
	await expect.poll(() => asked.at(-1)).toBe('carry_stop');
	await context.close();
});
