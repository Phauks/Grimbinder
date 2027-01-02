import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { build } from 'vite';
import { packPanel } from '../src/lib/core/twitch/panel.ts';

// The viewer panel on Twitch (plan M227, programs/twitch-panel), as Twitch opens it: its built files
// on another site, with a stand-in for Twitch's helper (https://dev.twitch.tv/docs/extensions/reference/).

const PANEL = 'https://panel.example';
const FILES = fileURLToPath(new URL('../test-results/twitch-panel/', import.meta.url));
const TYPES: Record<string, string> = {
	html: 'text/html',
	js: 'text/javascript',
	css: 'text/css',
	svg: 'image/svg+xml'
};
const HELPER = `window.sent = [];
window.Twitch = { ext: {
	onAuthorized: (tell) => setTimeout(() => tell({ channelId: '42' })),
	onContext: (tell) => tell({ theme: 'light' }),
	listen: (target, hear) => (window.hear = (message) => hear(target, 'application/json', message)),
	send: (...message) => window.sent.push(message),
	configuration: {
		onChanged: (tell) => setTimeout(tell),
		set: (...kept) => window.sent.push(kept)
	}
} };`;
type Stood = Window & { sent: string[][]; hear: (message: string) => void };

test.beforeAll(async () => {
	const configFile = fileURLToPath(
		new URL('../programs/twitch-panel/vite.config.ts', import.meta.url)
	);
	const outDir = `${FILES}${test.info().workerIndex}`;
	await build({ configFile, logLevel: 'silent', build: { outDir } });
});

async function open(page: Page, file: string, worker: number): Promise<void> {
	await page.route('https://extension-files.twitch.tv/**', (route) =>
		route.fulfill({ contentType: TYPES.js, body: HELPER })
	);
	await page.route(`${PANEL}/**`, async (route) => {
		const name = new URL(route.request().url()).pathname;
		const contentType = TYPES[name.split('.').pop()!];
		await route.fulfill({ contentType, body: await readFile(`${FILES}${worker}${name}`) });
	});
	await page.goto(`${PANEL}/${file}`);
}

test('the panel shows the game it hears of, and none once it is cleared', async ({
	page
}, testInfo) => {
	await open(page, 'config.html', testInfo.workerIndex);
	await page.getByRole('button', { name: 'Show a made-up game' }).click();
	await expect(page.getByRole('status')).toHaveText('The made-up game is on your panel.');
	await page.getByRole('button', { name: 'Clear it' }).click();
	await expect(page.getByRole('status')).toHaveText('Your panel is empty again.');
	const sent = await page.evaluate(() => (window as unknown as Stood).sent);
	expect(sent.map((s) => s[0])).toEqual(['broadcaster', 'broadcast', 'broadcaster', 'broadcast']);
	const [game, none] = [sent[1][2], sent[3][2]];
	expect(game.length).toBeLessThanOrEqual(5000);

	// The size Twitch gives a panel under a stream.
	await page.setViewportSize({ width: 318, height: 500 });
	await page.clock.install();
	const elsewhere: string[] = [];
	page.on('request', (request) => {
		if (!/^https:\/\/(panel\.example|extension-files\.twitch\.tv)\//.test(request.url()))
			elsewhere.push(request.url());
	});
	await open(page, 'viewer.html', testInfo.workerIndex);
	await expect(page.getByText('No game right now')).toBeVisible();
	const hear = (message: string) =>
		page.evaluate((text) => (window as unknown as Stood).hear(text), message);
	await hear(game);
	await expect(page.getByRole('tab', { name: 'Script' })).toHaveAttribute('aria-selected', 'true');
	await expect(page.getByRole('heading', { name: 'Card Counter' })).toBeVisible();
	// Its pictures are its own files: a viewer's device asks our server for nothing.
	await expect
		.poll(() =>
			page
				.locator('.disc img')
				.first()
				.evaluate((img: HTMLImageElement) => img.naturalWidth)
		)
		.toBeGreaterThan(0);
	expect(elsewhere).toEqual([]);
	await page.getByRole('tab', { name: 'Votes' }).click();
	await expect(page.getByRole('tabpanel')).toContainText('3 of 4 votes');
	await page.getByRole('tab', { name: 'Players' }).click();
	// The game goes on: whoever reads the players stays there.
	await hear(game);
	await expect(page.getByRole('tabpanel')).toContainText('Type !guess and a name in chat');
	await expect(page.getByRole('tabpanel')).toContainText('Player 7');
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(318);
	// A card game has no board: its name and its players, with no script or votes to open.
	const seats = [{ number: 1, name: 'Ana' }, { number: 2 }];
	await hear(await packPanel({ at: Date.now(), party: 'Hearts', seats, votes: [] }));
	await expect(page.locator('header')).toHaveText('Hearts2 players');
	await expect(page.getByRole('tab')).toHaveText(['Players']);
	await expect(page.getByRole('tabpanel')).toContainText('Ana');
	await hear(none);
	await expect(page.getByText('No game right now')).toBeVisible();

	// The streamer's device went away without a word.
	await hear(game);
	await expect(page.getByRole('tabpanel')).toBeVisible();
	await page.clock.fastForward('14:00');
	await expect(page.getByRole('tabpanel')).toBeVisible();
	await page.clock.fastForward('02:00');
	await expect(page.getByText('No game right now')).toBeVisible();
});
