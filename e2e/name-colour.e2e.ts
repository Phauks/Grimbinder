import { expect, test, type Locator, type Page } from '@playwright/test';
import { chooseScript, toBoard } from './new-game.ts';
import { openProfile, setPlayerName, sitInSeat } from './player-name.ts';
import { closePane, openPane } from './players.ts';
import { openChat, phoneChat } from './storyteller-chat.ts';
import { openTab } from './tabs.ts';

// The colour of your name (Trevor, 2026-12-25, "A: Coloured names where people talk"): each
// person picks their own in their Profile, and everyone reads their name in it where people
// talk. The board's names stay as they were.

/** How a name is drawn: the colour on screen, which the theme keeps readable. */
const inkOf = (name: Locator) => name.evaluate((el) => getComputedStyle(el).color);

/** What a picked colour is drawn as on a dark or a light page, as the browser names it. */
const inkFor = (page: Page, picked: string, scheme: 'dark' | 'light') =>
	page.evaluate(
		([picked, scheme]) => {
			const probe = document.createElement('span');
			const lightness = scheme === 'dark' ? 'max(l, 0.76)' : 'min(l, 0.48)';
			probe.style.color = `oklch(from ${picked} ${lightness} c h)`;
			document.body.append(probe);
			const colour = getComputedStyle(probe).color;
			probe.remove();
			return colour;
		},
		[picked, scheme] as const
	);

test('a player and the Storyteller each read the other’s name in the colour they picked', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(120_000);
	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
	// The Storyteller picked theirs before; a player picks below, from their Profile.
	await page.evaluate(() =>
		localStorage.setItem('grim-games:player-settings:v1', JSON.stringify({ nameColour: '#b9a3ff' }))
	);
	await page.reload();
	await chooseScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const board = new URL(page.url()).pathname;
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	await page.goto(board);

	const context = await browser.newContext({ ...testInfo.project.use });
	const phone = await context.newPage();
	await phone.goto(`/join/${code}`);
	const profile = await openProfile(phone);
	await setPlayerName(phone, 'Ann');
	const swatches = profile.getByTestId('name-colour');
	await swatches.scrollIntoViewIfNeeded();
	// Every colour is big enough to press, however narrow the screen.
	const box = (await swatches.getByTestId('custom-colour').locator('..').boundingBox())!;
	expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43);
	await swatches.getByText('Rose', { exact: true }).locator('..').tap();
	await phone.keyboard.press('Escape');
	await openTab(phone, 'Grim');
	await sitInSeat(phone, 1);

	// Both write: the Storyteller's chat is two-way once their Chat is on.
	const session = await openPane(page, 'Call');
	await session.getByTestId('call-switch').getByText('Chat', { exact: true }).tap();
	await closePane(page);
	const mine = await phoneChat(phone);
	await mine.getByRole('textbox').fill('Can I swap seats?');
	await mine.getByRole('button', { name: 'Send', exact: true }).tap();
	await expect(mine.getByRole('textbox')).toHaveValue('');

	const chats = await openPane(page, 'Chat');
	const row = chats.getByTestId('chat-list-item').filter({ hasText: 'Ann' });
	const inList = row.getByTestId('name-text').first();
	// Where the list and the open chat take turns, this is the list; beside it, the same.
	const theirs = await openChat(chats, 'Ann');
	const onLine = theirs.getByTestId('chat-line').getByTestId('name-text').first();
	await expect(onLine).toHaveText('Ann');
	await expect(onLine).toHaveClass('name-ink');
	// The sidebar is a light page in every theme, so the hue is dark enough to read there.
	const rose = await inkFor(page, '#ff8fa3', 'light');
	await expect.poll(() => inkOf(onLine)).toBe(rose);
	if (await inList.isVisible()) await expect(inList).toHaveClass('name-ink');

	await theirs.getByRole('textbox').fill('After the vote');
	await theirs.getByRole('button', { name: 'Send', exact: true }).tap();
	const storyteller = mine.getByTestId('chat-line').getByTestId('name-text').first();
	await expect(storyteller).toHaveText('Storyteller');
	const violet = await inkFor(phone, '#b9a3ff', 'light');
	await expect.poll(() => inkOf(storyteller)).toBe(violet);
	// On a dark page the same hue is light enough.
	await phone
		.locator('.subject-pane')
		.evaluateAll((panes) =>
			panes.forEach((pane) => pane.setAttribute('data-color-scheme', 'dark'))
		);
	await expect.poll(() => inkOf(storyteller)).toBe(await inkFor(phone, '#b9a3ff', 'dark'));
	await context.close();
});
