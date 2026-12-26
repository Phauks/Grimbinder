import { leaveBuildersOnClocktower } from './clocktower-builders.ts';
import { expect, test } from '@playwright/test';
import { openSettingsDialog } from './shell.ts';
import { toBoard, chooseScript } from './new-game.ts';
import { openBand, openTheme } from './theme.ts';

test.beforeEach(({ page }) => leaveBuildersOnClocktower(page));

test('an info token is shown full screen and only the close button hides it', async ({ page }) => {
	await page.goto('/info-tokens');
	await page.getByRole('button', { name: 'This is the Demon', exact: true }).tap();

	const shown = page.getByTestId('show-to-player');
	await expect(shown).toBeVisible();
	await expect(shown.getByRole('heading')).toHaveText('This is the Demon');
	// Opaque: it covers the whole viewport.
	const box = await shown.boundingBox();
	const viewport = page.viewportSize();
	expect(box?.width).toBe(viewport?.width);
	expect(box?.height).toBe(viewport?.height);

	// A tap on the background does nothing (Pocket Grimoire #28).
	await page.touchscreen.tap(20, (viewport?.height ?? 600) - 20);
	await expect(shown).toBeVisible();

	await shown.getByRole('button', { name: 'Close' }).tap();
	await expect(shown).toBeHidden();
});

test('"You are" asks for a character, then shows its token and ability', async ({ page }) => {
	await page.goto('/info-tokens');
	await page.getByRole('button', { name: 'You are', exact: true }).tap();
	await page.getByRole('searchbox', { name: 'Search characters' }).fill('Empath');
	await page.getByRole('button', { name: 'Empath', exact: true }).tap();
	await page.getByRole('button', { name: 'Confirm' }).tap();

	const shown = page.getByTestId('show-to-player');
	await expect(shown.getByRole('heading')).toHaveText('You are');
	await expect(shown.getByRole('img', { name: /Empath token/ })).toBeVisible();
	await expect(shown).toContainText('Each night, you learn how many of your 2 alive neighbors');
	// The name and ability are the Script tab's row, under the token (Trevor, 2026-11-02).
	await expect(shown.getByTestId('shown-character').locator('.ring-row')).toHaveCount(1);
});

test('a shown card fills the screen with its words, never past it', async ({ page }) => {
	// Trevor (2026-11-14): read from across the table, "as big as the screen", picked B.
	await page.goto('/info-tokens');
	await page.getByRole('button', { name: 'You are', exact: true }).tap();
	await page.getByRole('searchbox', { name: 'Search characters' }).fill('Empath');
	await page.getByRole('button', { name: 'Empath', exact: true }).tap();
	await page.getByRole('button', { name: 'Confirm' }).tap();
	const shown = page.getByTestId('show-to-player');
	const caption = shown.getByTestId('shown-character').locator('.caption');
	await expect(caption).toContainText('Each night, you learn how many');
	// The ability grows past its old largest size (1.5rem, 24px).
	await expect
		.poll(() => caption.evaluate((el) => parseFloat(getComputedStyle(el).fontSize)))
		.toBeGreaterThan(30);
	const content = shown.locator('.content');
	expect(
		await content.evaluate(
			(el) => el.scrollHeight <= el.clientHeight && el.scrollWidth <= el.clientWidth
		)
	).toBe(true);
	// The title stays smaller than it would grow alone: the room goes to the ability.
	const heading = await shown
		.getByRole('heading')
		.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
	expect(heading).toBeLessThanOrEqual(64 * 1.4 + 1);
	await shown.getByRole('button', { name: 'Close' }).tap();

	// A card of words alone fills the screen, and never splits a word to do it.
	await page.getByRole('button', { name: 'This is the Demon', exact: true }).tap();
	const title = shown.getByRole('heading');
	await expect
		.poll(() => title.evaluate((el) => parseFloat(getComputedStyle(el).fontSize)))
		.toBeGreaterThan(64);
	const lines = await title.evaluate((el) => {
		const range = document.createRange();
		const text = el.textContent ?? '';
		const node = [...el.querySelectorAll('*'), el]
			.flatMap((n) => [...n.childNodes])
			.find((n) => n.nodeType === Node.TEXT_NODE && n.textContent?.includes('Demon'))!;
		const at = node.textContent!.indexOf('Demon');
		range.setStart(node, at);
		range.setEnd(node, at + 'Demon'.length);
		return { rows: new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size, text };
	});
	expect(lines.rows).toBe(1);
	expect(await shown.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
});

test('a shown character stops growing before its name is cut or a word breaks', async ({
	page
}) => {
	// Trevor (2026-11-16): on a phone the Washerwoman read "WASH..." and her ability ran one
	// word to a line, with the period on a line of its own.
	await page.goto('/info-tokens');
	await page.getByRole('button', { name: 'You are', exact: true }).tap();
	await page.getByRole('searchbox', { name: 'Search characters' }).fill('Washerwoman');
	await page.getByRole('button', { name: 'Washerwoman', exact: true }).tap();
	await page.getByRole('button', { name: 'Confirm' }).tap();
	const caption = page.getByTestId('shown-character').locator('.caption');
	await expect(caption).toContainText('particular Townsfolk.');
	const name = caption.locator('.band-name');
	await expect.poll(() => name.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
	// "Townsfolk." stays whole on one line.
	const rows = await caption.locator('.ring-ability').evaluate((el) => {
		const node = [...el.childNodes].find((n) => n.textContent?.includes('Townsfolk.'))!;
		const at = node.textContent!.indexOf('Townsfolk.');
		const range = document.createRange();
		range.setStart(node, at);
		range.setEnd(node, at + 'Townsfolk.'.length);
		return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
	});
	expect(rows).toBe(1);
	// The row's ring keeps its normal size while the words grow (Trevor, 2026-11-16: B).
	const ring = await caption.locator('.ring').evaluate((el) => el.getBoundingClientRect().width);
	const rem = await page.evaluate(() =>
		parseFloat(getComputedStyle(document.documentElement).fontSize)
	);
	expect(ring).toBeLessThanOrEqual(4.4 * 1.5 * rem + 1);
});

test('a shown token fits the screen at any token size', async ({ page }) => {
	// Trevor (2026-10-19): at 150% the Sweetheart ran off the phone. Token size is for the board
	// only now, so the player's view fits the token to the screen at the largest size too.
	const settings = await openTheme(page, 'Character tokens');
	await settings.getByRole('slider', { name: 'Character token size' }).fill('2');
	await openBand(settings, 'Reminder tokens');
	await settings.getByRole('slider', { name: 'Reminder token size' }).fill('2');
	await page.goto('/info-tokens');

	await page.getByRole('button', { name: 'You are', exact: true }).tap();
	await page.getByRole('searchbox', { name: 'Search characters' }).fill('Sweetheart');
	await page.getByRole('button', { name: 'Sweetheart', exact: true }).tap();
	await page.getByRole('button', { name: 'Confirm' }).tap();

	const shown = page.getByTestId('show-to-player');
	const token = shown.getByTestId('shown-character').locator('.token').first();
	await expect(token).toBeVisible();
	const viewport = page.viewportSize()!;
	const box = (await token.boundingBox())!;
	expect(box.x).toBeGreaterThanOrEqual(0);
	expect(box.y).toBeGreaterThanOrEqual(0);
	expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
	expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
	// At most three quarters of the width, as at 100% (ShownCard).
	expect(box.width).toBeLessThanOrEqual(viewport.width * 0.75 + 1);
	// Nothing in the player's view runs past the edge either.
	expect(await shown.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
});

test('a custom info token keeps its bold words and survives a reload', async ({ page }) => {
	await page.goto('/info-tokens');
	await page.getByRole('button', { name: 'New info token' }).tap();
	await page.getByRole('textbox', { name: 'Text' }).fill('You are **mad** about something');
	await page.getByRole('button', { name: 'Confirm' }).tap();

	await page.reload();
	const card = page.getByRole('button', { name: 'You are mad about something', exact: true });
	await expect(card.locator('strong')).toHaveText('mad');
	await card.tap();
	await expect(page.getByTestId('show-to-player').locator('strong')).toHaveText('mad');
	await page.getByTestId('show-to-player').getByRole('button', { name: 'Close' }).tap();

	// Delete confirms in its own dialog; Cancel keeps the card.
	await page.getByRole('button', { name: 'Delete You are mad about something' }).tap();
	await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel' }).tap();
	await expect(card).toBeVisible();
	await page.getByRole('button', { name: 'Delete You are mad about something' }).tap();
	await page.getByRole('alertdialog').getByRole('button', { name: 'Confirm' }).tap();
	await page.reload();
	await expect(card).toHaveCount(0);
});

test('the Info and Custom sections collapse and stay that way', async ({ page }) => {
	await page.goto('/info-tokens');
	const toggle = page.getByRole('button', { name: 'Info', exact: true });
	await expect(toggle).toHaveAttribute('aria-expanded', 'true');
	await toggle.tap();
	await expect(page.getByRole('button', { name: 'You are', exact: true })).toBeHidden();
	await page.reload();
	await expect(page.getByRole('button', { name: 'Info', exact: true })).toHaveAttribute(
		'aria-expanded',
		'false'
	);
	await page.getByRole('button', { name: 'Info', exact: true }).tap();
	await expect(page.getByRole('button', { name: 'You are', exact: true })).toBeVisible();
});

test('with "Show characters as tokens" off, a shown character is only its script row', async ({
	page
}) => {
	await page.goto('/info-tokens');
	// The Storyteller's choice (Trevor, 2026-11-02): tokens, or rows as the script lists them.
	const settings = await openSettingsDialog(page);
	await settings
		.getByRole('navigation', { name: 'Settings sections' })
		.getByRole('button', { name: 'Blood on the Clocktower', exact: true })
		.tap();
	await settings.getByText('Show characters as tokens', { exact: true }).tap();
	await expect(
		settings.getByRole('checkbox', { name: 'Show characters as tokens', includeHidden: true })
	).not.toBeChecked();
	await settings.getByRole('button', { name: 'Close' }).tap();
	await expect(settings).toBeHidden();

	await page.getByRole('button', { name: 'This player is', exact: true }).tap();
	const search = page.getByRole('searchbox', { name: 'Search characters' });
	await search.fill('Empath');
	await page.getByRole('button', { name: 'Empath', exact: true }).tap();
	await search.fill('Imp');
	await page.getByRole('button', { name: 'Imp', exact: true }).tap();
	await page.getByRole('button', { name: 'Confirm' }).tap();
	const shown = page.getByTestId('show-to-player');
	await expect(shown.getByTestId('shown-rows').locator('.ring-row')).toHaveCount(2);
	await expect(shown).toContainText('Each night, you learn how many of your 2 alive neighbors');
	await expect(shown.getByTestId('shown-characters')).toHaveCount(0);
	await expect(shown.getByTestId('shown-character')).toHaveCount(0);
});

test('"This player is" shows several characters, e.g. for the Dreamer', async ({ page }) => {
	await page.goto('/info-tokens');
	await page.getByRole('button', { name: 'This player is', exact: true }).tap();
	const search = page.getByRole('searchbox', { name: 'Search characters' });
	await search.fill('Empath');
	await page.getByRole('button', { name: 'Empath', exact: true }).tap();
	await search.fill('Imp');
	await page.getByRole('button', { name: 'Imp', exact: true }).tap();
	await page.getByRole('button', { name: 'Confirm' }).tap();
	const shown = page.getByTestId('show-to-player');
	// Several characters are the standard rows, name and ability (Trevor, 2026-11-14).
	await expect(shown.getByTestId('shown-rows').locator('.ring-row')).toHaveCount(2);
	await expect(shown).toContainText('Each night, you learn how many of your 2 alive neighbors');
	await expect(shown).toContainText('Each night*, choose a player: they die.');
	await expect(shown.getByTestId('shown-character')).toHaveCount(0);
	expect(await shown.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
});

test("a character's own card is filled in and shown, e.g. the Mezepheles's secret word", async ({
	page
}) => {
	await page.goto('/info-tokens');
	// The section says, in a popover, that these cards are only used while the character is in play.
	await page.getByRole('button', { name: 'About Character-Specific cards' }).tap();
	await expect(page.getByRole('dialog', { name: 'Character-Specific' })).toContainText(
		'Only used while the character is in play.'
	);
	await page.keyboard.press('Escape');
	await page.getByRole('button', { name: 'Your Secret Word is (Mezepheles)', exact: true }).tap();
	// The card's words as the title, its character below, no brackets (Trevor, 2026-10-18).
	const dialog = page.getByRole('dialog', { name: /Mezepheles\s*Your Secret Word is$/ });
	await expect(dialog).toContainText('Mezepheles');
	await dialog.getByRole('textbox', { name: 'Word' }).fill('lantern');
	await dialog.getByRole('textbox', { name: 'Word' }).press('Enter');
	const shown = page.locator('[data-testid="show-to-player"][open]');
	await expect(shown.getByRole('heading')).toHaveText('Your Secret Word is');
	await expect(shown).toContainText('lantern');
	await shown.getByRole('button', { name: 'Close' }).tap();
	// The word is kept for the next time.
	await page.getByRole('button', { name: 'Your Secret Word is (Mezepheles)', exact: true }).tap();
	await expect(dialog.getByRole('textbox', { name: 'Word' })).toHaveValue('lantern');
});

test('custom cards: bold and italic buttons, alphabetical order, and the New tile last', async ({
	page
}) => {
	await page.goto('/info-tokens');
	for (const text of ['Zebra card', 'apple card']) {
		await page.getByRole('button', { name: 'New info token' }).tap();
		await page.getByRole('textbox', { name: 'Text' }).fill(text);
		await page.getByRole('button', { name: 'Confirm' }).tap();
	}
	await page.getByRole('button', { name: 'New info token' }).tap();
	const field = page.getByRole('textbox', { name: 'Text' });
	await field.fill('You are cursed');
	// Select "cursed", then make it bold with the button, no markers typed.
	await field.evaluate((el) => {
		const text = el.firstChild!;
		const range = document.createRange();
		range.setStart(text, 8);
		range.setEnd(text, 14);
		const selection = document.getSelection()!;
		selection.removeAllRanges();
		selection.addRange(range);
	});
	await page.getByRole('button', { name: 'Bold' }).tap();
	await expect(page.getByRole('button', { name: 'Bold' })).toHaveAttribute('aria-pressed', 'true');
	await page.getByRole('button', { name: 'Confirm' }).tap();

	await expect(
		page.getByRole('button', { name: 'You are cursed', exact: true }).locator('strong')
	).toHaveText('cursed');
	// Alphabetical, whatever the case; the New tile stays last.
	const names = await page
		.getByRole('button', { name: /^(apple card|Zebra card|You are cursed|New info token)$/ })
		.allTextContents();
	expect(names.map((n) => n.trim())).toEqual(['apple card', 'You are cursed', 'Zebra card', 'New']);
});

test("Share blurs what is behind it, on setup's Characters screen as on the board", async ({
	page
}) => {
	// Trevor, 2026-10-26 (playtest): players look at the join code, so nothing behind it may be
	// read. The player view itself is already opaque.
	await page.goto('/new');
	await chooseScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const blurred = () =>
		page
			.locator("[data-scope='dialog'][data-part='backdrop']")
			.last()
			.evaluate((el) => getComputedStyle(el).backdropFilter);
	await page.getByRole('button', { name: 'Share', exact: true }).tap();
	await expect(page.getByRole('dialog', { name: 'Share' })).toBeVisible();
	expect(await blurred()).toContain('blur');
	await page.keyboard.press('Escape');
	await page.goto(`${new URL(page.url()).pathname}/setup`);
	await page.getByRole('button', { name: 'Share' }).tap();
	await expect(page.getByRole('dialog', { name: 'Share' })).toBeVisible();
	expect(await blurred()).toContain('blur');
});
