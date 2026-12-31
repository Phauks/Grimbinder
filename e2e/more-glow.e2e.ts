import { expect, test, type Locator } from '@playwright/test';
import { glowOf } from './glow.ts';
import { chooseScript, toBoard } from './new-game.ts';
import { openPane, paneButton } from './players.ts';
import { menuAt, openSettingsDialog } from './shell.ts';

// Trevor (2026-12-23): "We should add visual cues when something is above or below and you can't
// see it", "just do like a glowing line" (ui/more-glow.ts). A line glows along the edge of a box
// that has more past it, over the box, so nothing moves as it comes and goes.

/** Scrolls a box through its top, middle and end, checking its lines at each. */
async function followsScrolling(box: Locator) {
	const scrollTo = (share: number) =>
		box.evaluate((el, s) => (el.scrollTop = (el.scrollHeight - el.clientHeight) * s), share);
	const first = await box.evaluate((el) => el.firstElementChild!.getBoundingClientRect().width);
	await scrollTo(0);
	await expect.poll(() => glowOf(box)).toEqual({ above: false, below: true });
	await scrollTo(0.5);
	await expect.poll(() => glowOf(box)).toEqual({ above: true, below: true });
	await scrollTo(1);
	await expect.poll(() => glowOf(box)).toEqual({ above: true, below: false });
	expect(await box.evaluate((el) => el.firstElementChild!.getBoundingClientRect().width)).toBe(
		first
	);
}

test('Settings glows where there is more above or below, and takes taps through the line', async ({
	page
}) => {
	// Short enough that a phone's list of sections scrolls.
	const { width, height } = page.viewportSize()!;
	await page.setViewportSize({ width, height: Math.round(height * 0.75) });
	await page.goto('/workshop/search');
	const dialog = await openSettingsDialog(page);
	// A phone shows the list of sections, a tablet the open section beside it.
	const box = dialog.locator('.side, .content').filter({ visible: true }).last();
	await followsScrolling(box);
	const at = (await box.boundingBox())!;
	const hit = await page.evaluate(
		([x, y]) => document.elementFromPoint(x, y)?.localName,
		[at.x + at.width / 2, at.y + 1]
	);
	expect(hit).not.toBe('more-glow');
});

test("the game pane's Script glows where there is more above or below", async ({ page }) => {
	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	await openPane(page, 'Script');
	await followsScrolling(page.getByTestId('pane-script'));
});

test("the sidebar's places glow, and a bar pinned to the foot hides none of them", async ({
	page
}) => {
	await page.setViewportSize({ width: 1024, height: 500 });
	await page.goto('/character-analyzer');
	// The one section with more places than a short window has room for.
	const menu = await menuAt(page, 'App');
	const places = menu.getByRole('tabpanel', { name: 'App' }).locator('.places');
	await followsScrolling(places);
	const dock = (await page.locator('.pinned-bottom').boundingBox())!;
	const box = (await places.boundingBox())!;
	expect(box.y + box.height).toBeLessThanOrEqual(dock.y + 1);
});

// Trevor (2026-12-27): "in the history tab, we have the glow that shows more is beneath too high
// inside of the box, it shows under every line, even single lines". A name badge's tap area is
// taller than its line, and counted as more to scroll to.
test("an ended game's History glows only for words that are past an edge", async ({ page }) => {
	// Tall enough for the whole of History under an upright tablet's board.
	const { width, height } = page.viewportSize()!;
	await page.setViewportSize({ width, height: Math.round(height * 1.1) });
	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	await page.getByRole('button', { name: /^Seat 1:/ }).tap();
	// Named, so the change is short enough for a phone's two lines.
	await page.getByRole('button', { name: 'Edit player name' }).tap();
	await page.getByRole('textbox', { name: 'Player name' }).fill('Ana');
	await page.getByRole('textbox', { name: 'Player name' }).press('Enter');
	await page.getByRole('button', { name: 'Choose' }).first().tap();
	await page
		.getByRole('dialog', { name: /^Character for/ })
		.getByRole('button', { name: 'Right Hand', exact: true })
		.tap();
	await page.keyboard.press('Escape');
	await paneButton(page, 'Session', 'End game');
	const end = page.getByRole('alertdialog', { name: 'End game?' });
	await end.getByRole('button', { name: 'Confirm', exact: true }).tap();

	// One change with a badge in it: nothing to scroll to, and no line.
	const strip = page.getByTestId('history-strip');
	const line = strip.locator('.line');
	await expect(line).toContainText('Right Hand');
	await expect.poll(() => glowOf(line)).toEqual({ above: false, below: false });

	const history = (await openPane(page, 'History')).getByTestId('history').locator('.history');
	await expect(history).toContainText('Right Hand');
	await expect.poll(() => glowOf(history)).toEqual({ above: false, below: false });
});

test("History's line under the board glows at the strip's foot when a change is too long", async ({
	page
}) => {
	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	await paneButton(page, 'Session', 'End game');
	const end = page.getByRole('alertdialog', { name: 'End game?' });
	await end.getByRole('button', { name: 'Confirm', exact: true }).tap();
	const strip = page.getByTestId('history-strip');
	const line = strip.locator('.line');
	await expect(line).toContainText('8 seats');
	// No change is this long in a test's game, so its words are made longer by hand.
	await line.locator('p').evaluate((p) => p.append(' and so on'.repeat(60)));
	await expect.poll(() => glowOf(line)).toEqual({ above: false, below: true });
	const foot = async (box: Locator) => {
		const at = (await box.boundingBox())!;
		return at.y + at.height;
	};
	expect((await foot(strip)) - (await foot(line))).toBeLessThan(12);
});
